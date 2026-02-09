declare module 'sql.js' {
  export interface Database {
    run(sql: string, ...params: any[]): void;
    prepare(sql: string): Statement;
    exec(sql: string): any[];
    export(): Uint8Array;
    close(): void;
  }

  export interface Statement {
    run(...params: any[]): void;
    get(...params: any[]): any;
    all(...params: any[]): any[];
    step(): boolean;
    getAsObject(): any;
    free(): void;
  }

  export interface SqlJsStatic {
    Database: {
      new(data?: Uint8Array): Database;
    };
  }

  export default function SqlJs(config?: { locateFile?: (file: string) => string }): Promise<SqlJsStatic>;
}
