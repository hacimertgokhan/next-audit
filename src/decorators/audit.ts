import 'reflect-metadata';
import { NextRequest, NextResponse } from 'next/server';
import { loadConfig } from '../config';
import { saveAuditLog } from '../lib/mysql';
import { AuditLogEntry } from '../types';

export function Audit(options?: { actionType?: string }) {
    return function (
        target: any,
        propertyKey: string,
        descriptor: PropertyDescriptor
    ) {
        const originalMethod = descriptor.value;

        descriptor.value = async function (...args: any[]) {
            const startTime = Date.now();
            let req: NextRequest | undefined;
            let context: any;


            for (const arg of args) {
                if (arg instanceof Request || (arg && arg.constructor && arg.constructor.name === 'NextRequest')) {
                    req = arg as NextRequest;
                    break;
                }
            }


            const url = req?.url || '';
            const method = req?.method || 'UNKNOWN';
            const userAgent = req?.headers.get('user-agent') || '';


            let oldData = null;
            let newData = null;


            let result;
            let status = 200;
            let errorOccurred = false;

            try {
                result = await originalMethod.apply(this, args);


                if (result instanceof Response) {
                    status = result.status;



                    try {
                        const clone = result.clone();
                        const bodyText = await clone.text();
                        if (bodyText) {
                            try {
                                const json = JSON.parse(bodyText);

                                if (method === 'DELETE') {
                                    oldData = json;
                                } else if (method === 'POST' || method === 'PUT' || method === 'PATCH') {
                                    newData = json;
                                }
                            } catch (e) {

                            }
                        }
                    } catch (e) {

                    }
                } else {

                    if (method === 'DELETE') {
                        oldData = result;
                    } else {
                        newData = result;
                    }
                }

            } catch (error: any) {
                errorOccurred = true;
                status = 500;

                if (error.status) status = error.status;
                if (error.statusCode) status = error.statusCode;
                throw error;
            } finally {
                const duration = Date.now() - startTime;
                const config = loadConfig();

                if (config) {
                    const clientIp = req?.headers.get('x-forwarded-for')?.split(',')[0] ||
                        (req as any)?.ip ||
                        (req as any)?.socket?.remoteAddress || '';

                    const entry: AuditLogEntry = {
                        timestamp: new Date(),
                        method,
                        url,
                        action_type: options?.actionType || method,
                        status,
                        duration_ms: duration,
                        user_agent: userAgent,
                        ip: clientIp,
                        old_value: oldData,
                        new_value: newData,
                    };

                    saveAuditLog(entry, config).catch(e => console.error('Audit Log Error', e));
                }
            }

            return result;
        };

        return descriptor;
    };
}
