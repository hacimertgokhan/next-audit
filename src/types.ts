export interface AuditConfig {
    database: {
        url?: string;
        host?: string;
        port?: number;
        user?: string;
        password?: string;
        database?: string;
    };
    tableName?: string;
    debug?: boolean;
    testMode?: boolean;
}

export type AuditLogEntry = {
    id?: number;
    timestamp: Date;
    method: string;
    url: string;
    user_id?: string | number | null;
    entity?: string;
    entity_id?: string | number | null;
    old_value?: any;
    new_value?: any;
    action_type: string;
    status: number;
    duration_ms: number;
    ip?: string;
    user_agent?: string;
}

export interface AuditLogFilter {
    userId?: string | number;
    entity?: string;
    entityId?: string | number;
    method?: string;
    status?: number;
    startDate?: Date;
    endDate?: Date;
    limit?: number;
    offset?: number;
}

export interface AuditRevertResult {
    entity: string;
    entityId: string | number;
    revertData: any;
    originalAction: string;
    timestamp: Date;
}
