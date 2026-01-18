import path from 'path';
import fs from 'fs';
import { AuditConfig } from './types';

let cachedConfig: AuditConfig | null = null;

/**
 * Manually set the audit configuration. 
 * This is useful if you want to load config from a different source.
 */
export function setAuditConfig(config: AuditConfig) {
    cachedConfig = config;
}

/**
 * Loads the configuration from audit.conf.js or audit.conf.ts in the project root.
 * Falls back to environment variables if no config file is found.
 */
export function loadConfig(): AuditConfig {
    if (cachedConfig) return cachedConfig;

    // Potential paths for audit.conf.ts or audit.conf.js
    const configPathTs = path.resolve(process.cwd(), 'audit.conf.ts');
    const configPathJs = path.resolve(process.cwd(), 'audit.conf.js');

    try {
        // Use eval('require') to bypass Webpack's static analysis in Next.js
        // This allows loading a file from the disk at runtime.
        const safeRequire = (p: string) => {
            try {
                // eslint-disable-next-line no-eval
                return eval('require')(p);
            } catch (e) {
                // Fallback for non-webpack environments
                if (typeof require !== 'undefined') {
                    // eslint-disable-next-line @typescript-eslint/no-var-requires
                    return require(p);
                }
                throw e;
            }
        };

        if (fs.existsSync(configPathJs)) {
            const userConfig = safeRequire(configPathJs);
            cachedConfig = userConfig.default || userConfig;
        } else if (fs.existsSync(configPathTs)) {
            try {
                // Try to register ts-node if it's available for .ts config files
                try {
                    safeRequire('ts-node/register');
                } catch (e) {
                    // ts-node not available, hope for the best or it might already be registered
                }
                const userConfig = safeRequire(configPathTs);
                cachedConfig = userConfig.default || userConfig;
            } catch (e) {
                console.warn('[Next-Audit] Found audit.conf.ts but could not load it directly. Please ensure it is compiled to js or use audit.conf.js');
            }
        }
    } catch (error) {
        // Only log if it's not a "module not found" error for the config files themselves
        // but wait, we already check fs.existsSync, so any error here is likely real.
        console.error('[Next-Audit] Error loading config:', error);
    }

    if (!cachedConfig) {
        // Fallback: environment variables
        cachedConfig = {
            database: {
                url: process.env.DATABASE_URL
            },
            debug: !!process.env.AUDIT_DEBUG
        };

        if (!process.env.DATABASE_URL) {
            console.warn('[Next-Audit] No config file found and DATABASE_URL not set. Audit might fail.');
        }
    }

    return cachedConfig!;
}
