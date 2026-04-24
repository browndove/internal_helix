import { neon, type NeonQueryFunction } from '@neondatabase/serverless';

/** Default Neon template queries: row objects, not full results / array mode */
type NeonSql = NeonQueryFunction<false, false>;

let _sql: NeonSql | null = null;

function getSql(): NeonSql {
    if (!_sql) {
        const url = process.env.DATABASE_URL;
        if (!url) {
            throw new Error(
                'No database connection string was provided to `neon()`. Perhaps an environment variable has not been set?'
            );
        }
        _sql = neon(url);
    }
    return _sql;
}

/**
 * Lazy Neon client so `import "@/lib/db"` does not call `neon()` at module load.
 * `next build` would otherwise fail when DATABASE_URL is missing during static analysis.
 * The same tagged-template API: sql`SELECT ...`
 */
const sql = new Proxy(function () {} as unknown as NeonSql, {
    apply(_target, thisArg, args) {
        return Reflect.apply(getSql() as unknown as CallableFunction, thisArg, args);
    },
    get(_target, prop, receiver) {
        const client = getSql() as object;
        const value = Reflect.get(client, prop, receiver);
        if (typeof value === 'function') {
            return (value as CallableFunction).bind(client);
        }
        return value;
    },
}) as NeonSql;

export default sql;
