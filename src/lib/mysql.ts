import { createPool, Pool, PoolConnection } from 'mysql2/promise';
import { AuditConfig, AuditLogEntry, AuditLogFilter, AuditRevertResult } from '../types';

// Use global to persist pool across HMR reloads in Next.js development
const globalForAudit = global as unknown as {
    _nextAuditPool?: Pool;
    _nextAuditConfig?: string;
    _nextAuditTableInitialized?: boolean;
};

export async function getDbConnection(config: AuditConfig): Promise<Pool> {
    const configKey = JSON.stringify(config.database);

    if (globalForAudit._nextAuditPool && globalForAudit._nextAuditConfig === configKey) {
        return globalForAudit._nextAuditPool;
    }

    // Cleanup old pool if config changed
    if (globalForAudit._nextAuditPool) {
        await globalForAudit._nextAuditPool.end().catch(() => { });
        globalForAudit._nextAuditTableInitialized = false;
    }

    const { database: dbConfig } = config;
    const poolOptions: any = {
        waitForConnections: true,
        connectionLimit: 10,
        maxIdle: 10,
        idleTimeout: 60000,
        queueLimit: 0,
        enableKeepAlive: true,
        keepAliveInitialDelay: 10000,
        connectTimeout: 10000,
    };

    let pool: Pool;

    if (dbConfig.url) {
        // Try to parse URL to avoid driver quirks with some IP formats
        try {
            const mysqlUrl = new URL(dbConfig.url.replace('mysql://', 'http://'));
            pool = createPool({
                ...poolOptions,
                host: mysqlUrl.hostname,
                port: parseInt(mysqlUrl.port) || 3306,
                user: mysqlUrl.username,
                password: mysqlUrl.password,
                database: mysqlUrl.pathname.substring(1),
            });
        } catch (e) {
            pool = createPool(dbConfig.url);
        }
    } else {
        pool = createPool({
            ...poolOptions,
            host: dbConfig.host,
            user: dbConfig.user,
            password: dbConfig.password,
            database: dbConfig.database,
            port: dbConfig.port || 3306,
        });
    }

    // Explicit error listener to clear global pool on fatal errors
    (pool as any).on('error', (err: any) => {
        if (err.code === 'PROTOCOL_CONNECTION_LOST' || err.fatal) {
            globalForAudit._nextAuditPool = undefined;
            globalForAudit._nextAuditTableInitialized = false;
        }
    });

    globalForAudit._nextAuditPool = pool;
    globalForAudit._nextAuditConfig = configKey;
    globalForAudit._nextAuditTableInitialized = false;

    return pool;
}

async function ensureTableExists(connection: PoolConnection, tableName: string) {
    if (globalForAudit._nextAuditTableInitialized) return;

    await connection.query(`
        CREATE TABLE IF NOT EXISTS \`${tableName}\` (
            id INT AUTO_INCREMENT PRIMARY KEY,
            timestamp DATETIME,
            method VARCHAR(10),
            url VARCHAR(255),
            user_id VARCHAR(50),
            entity VARCHAR(50),
            entity_id VARCHAR(50),
            old_value JSON,
            new_value JSON,
            action_type VARCHAR(50),
            status INT,
            duration_ms INT,
            ip VARCHAR(45),
            user_agent VARCHAR(255)
        )
    `);

    globalForAudit._nextAuditTableInitialized = true;
}

export async function saveAuditLog(entry: AuditLogEntry, config: AuditConfig) {
    if (config.testMode && config.debug) {
        console.log(`[Next-Audit] (Test Mode) Log: ${entry.method} ${entry.url}`);
        return;
    }

    let connection: PoolConnection | null = null;
    try {
        const pool = await getDbConnection(config);

        // Checkout connection from pool
        connection = await pool.getConnection();

        // One-time table initialization per pool lifecycle
        await ensureTableExists(connection, config.tableName || 'audit_logs');

        // Prepare values - ensure JSON is stringified or null
        const values = [
            entry.timestamp,
            entry.method,
            entry.url,
            entry.user_id || null,
            entry.entity || null,
            entry.entity_id || null,
            entry.old_value ? JSON.stringify(entry.old_value) : null,
            entry.new_value ? JSON.stringify(entry.new_value) : null,
            entry.action_type,
            entry.status,
            entry.duration_ms,
            entry.ip || null,
            entry.user_agent || null
        ];

        const tableName = config.tableName || 'audit_logs';
        await connection.query(
            `INSERT INTO \`${tableName}\` 
            (timestamp, method, url, user_id, entity, entity_id, old_value, new_value, action_type, status, duration_ms, ip, user_agent) 
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            values
        );

        if (config.debug) {
            console.log(`[Next-Audit] Log saved: ${entry.method} ${entry.url}`);
        }
    } catch (error: any) {
        const dbHost = config.database.url || config.database.host || 'unknown';
        console.error(`[Next-Audit] Failed to save audit log to ${dbHost}:`, error.message || error);

        // If it's a connection error, clear the pool so it recreates next time
        if (error.code === 'PROTOCOL_CONNECTION_LOST' || error.code === 'ETIMEDOUT' || error.fatal) {
            globalForAudit._nextAuditPool = undefined;
            globalForAudit._nextAuditTableInitialized = false;
        }
    } finally {
        if (connection) {
            connection.release();
        }
    }
}

export async function getAuditLogs(config: AuditConfig, filter: AuditLogFilter = {}): Promise<AuditLogEntry[]> {
    let connection: PoolConnection | null = null;
    try {
        const pool = await getDbConnection(config);
        connection = await pool.getConnection();

        const tableName = config.tableName || 'audit_logs';
        let query = `SELECT * FROM \`${tableName}\` WHERE 1=1`;
        const params: any[] = [];

        if (filter.userId) {
            query += ' AND user_id = ?';
            params.push(filter.userId);
        }
        if (filter.entity) {
            query += ' AND entity = ?';
            params.push(filter.entity);
        }
        if (filter.entityId) {
            query += ' AND entity_id = ?';
            params.push(filter.entityId);
        }
        if (filter.method) {
            query += ' AND method = ?';
            params.push(filter.method);
        }
        if (filter.status) {
            query += ' AND status = ?';
            params.push(filter.status);
        }
        if (filter.startDate) {
            query += ' AND timestamp >= ?';
            params.push(filter.startDate);
        }
        if (filter.endDate) {
            query += ' AND timestamp <= ?';
            params.push(filter.endDate);
        }

        query += ' ORDER BY timestamp DESC';

        if (filter.limit) {
            query += ' LIMIT ?';
            params.push(filter.limit);
        }
        if (filter.offset) {
            query += ' OFFSET ?';
            params.push(filter.offset);
        }

        const [rows]: any = await connection.query(query, params);
        return rows as AuditLogEntry[];
    } catch (error: any) {
        console.error('[Next-Audit] Failed to get audit logs:', error.message || error);
        return [];
    } finally {
        if (connection) connection.release();
    }
}

export async function getAuditById(config: AuditConfig, id: number): Promise<AuditLogEntry | null> {
    let connection: PoolConnection | null = null;
    try {
        const pool = await getDbConnection(config);
        connection = await pool.getConnection();

        const tableName = config.tableName || 'audit_logs';
        const [rows]: any = await connection.query(`SELECT * FROM \`${tableName}\` WHERE id = ?`, [id]);

        if (rows && rows.length > 0) {
            return rows[0] as AuditLogEntry;
        }
        return null;
    } catch (error: any) {
        console.error('[Next-Audit] Failed to get audit entry:', error.message || error);
        return null;
    } finally {
        if (connection) connection.release();
    }
}

export async function getRevertData(config: AuditConfig, id: number): Promise<AuditRevertResult | null> {
    const entry = await getAuditById(config, id);
    if (!entry || !entry.entity || !entry.entity_id) {
        return null;
    }

    // Reverting means:
    // 1. If it was an UPDATE, we return the old_value to be updated back.
    // 2. If it was a DELETE, we return the old_value to be re-inserted.
    // 3. If it was a POST (CREATE), reverting would mean deleting, but we only return data here.

    return {
        entity: entry.entity,
        entityId: entry.entity_id,
        revertData: entry.old_value || null,
        originalAction: entry.action_type,
        timestamp: entry.timestamp
    };
}
