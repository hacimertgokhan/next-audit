import { loadConfig } from './config';
import { getAuditLogs as getLogs, getAuditById as getById, getRevertData as getRevert } from './lib/mysql';
import { AuditLogFilter } from './types';

/**
 * Retrieves audit logs based on filters.
 * Only call this from Server Side (Server Components, API Routes, etc.)
 */
export async function getAuditLogs(filter?: AuditLogFilter) {
    const config = loadConfig();
    return getLogs(config, filter);
}

/**
 * Retrieves a single audit log entry by ID.
 * Only call this from Server Side.
 */
export async function getAuditDetail(id: number) {
    const config = loadConfig();
    return getById(config, id);
}

/**
 * Returns the data needed to revert a specific change.
 * Only call this from Server Side.
 */
export async function getAuditRevertData(id: number) {
    const config = loadConfig();
    return getRevert(config, id);
}
