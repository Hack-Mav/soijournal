import type { Database } from 'sql.js';

export interface Migration {
  version: number;
  description: string;
  up: (db: Database) => void;
  down?: (db: Database) => void;
}

export const migrations: Migration[] = [
  {
    version: 1,
    description: 'Initial database schema with encrypted fields',
    up: (db: Database) => {
      // Create entries table
      db.run(`
        CREATE TABLE IF NOT EXISTS entries (
          id TEXT PRIMARY KEY,
          content_encrypted TEXT NOT NULL,
          mood TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        )
      `);

      // Create moods table
      db.run(`
        CREATE TABLE IF NOT EXISTS moods (
          id TEXT PRIMARY KEY,
          date TEXT NOT NULL UNIQUE,
          mood TEXT NOT NULL,
          created_at TEXT NOT NULL
        )
      `);

      // Create settings table
      db.run(`
        CREATE TABLE IF NOT EXISTS settings (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          key TEXT NOT NULL UNIQUE,
          value_encrypted TEXT NOT NULL,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        )
      `);

      // Create audit_logs table
      db.run(`
        CREATE TABLE IF NOT EXISTS audit_logs (
          id TEXT PRIMARY KEY,
          timestamp TEXT NOT NULL,
          action TEXT NOT NULL,
          metadata_encrypted TEXT NOT NULL
        )
      `);

      // Create sync_metadata table
      db.run(`
        CREATE TABLE IF NOT EXISTS sync_metadata (
          device_id TEXT PRIMARY KEY,
          vector_clock TEXT NOT NULL,
          last_sync_at TEXT
        )
      `);

      // Create indexes
      db.run('CREATE INDEX IF NOT EXISTS idx_entries_created_at ON entries(created_at)');
      db.run('CREATE INDEX IF NOT EXISTS idx_entries_mood ON entries(mood)');
      db.run('CREATE INDEX IF NOT EXISTS idx_moods_date ON moods(date)');
      db.run('CREATE INDEX IF NOT EXISTS idx_audit_logs_timestamp ON audit_logs(timestamp)');
    },
    down: (db: Database) => {
      db.run('DROP TABLE IF EXISTS entries');
      db.run('DROP TABLE IF EXISTS moods');
      db.run('DROP TABLE IF EXISTS settings');
      db.run('DROP TABLE IF EXISTS audit_logs');
      db.run('DROP TABLE IF EXISTS sync_metadata');
    }
  }
];

export class MigrationService {
  private db: Database;

  constructor(db: Database) {
    this.db = db;
  }

  async getCurrentVersion(): Promise<number> {
    try {
      // Create migrations table if it doesn't exist
      this.db.run(`
        CREATE TABLE IF NOT EXISTS schema_migrations (
          version INTEGER PRIMARY KEY,
          applied_at TEXT NOT NULL
        )
      `);

      const result = this.db.exec('SELECT MAX(version) as version FROM schema_migrations');
      return result[0]?.values[0]?.[0] as number || 0;
    } catch (error) {
      console.error('Error getting current version:', error);
      return 0;
    }
  }

  async migrateTo(targetVersion?: number): Promise<void> {
    const currentVersion = await this.getCurrentVersion();
    const latestVersion = Math.max(...migrations.map(m => m.version));
    const version = targetVersion ?? latestVersion;

    if (currentVersion >= version) {
      console.log(`Database is already at version ${currentVersion}`);
      return;
    }

    console.log(`Migrating database from version ${currentVersion} to ${version}`);

    for (const migration of migrations) {
      if (migration.version > currentVersion && migration.version <= version) {
        console.log(`Applying migration ${migration.version}: ${migration.description}`);
        
        try {
          migration.up(this.db);
          
          // Record migration
          this.db.run(`
            INSERT INTO schema_migrations (version, applied_at)
            VALUES (?, ?)
          `, [migration.version, new Date().toISOString()]);
          
          console.log(`Migration ${migration.version} applied successfully`);
        } catch (error) {
          console.error(`Error applying migration ${migration.version}:`, error);
          throw error;
        }
      }
    }

    console.log(`Database migrated to version ${version}`);
  }

  async rollbackTo(targetVersion: number): Promise<void> {
    const currentVersion = await this.getCurrentVersion();

    if (currentVersion <= targetVersion) {
      console.log(`Database is already at or before version ${targetVersion}`);
      return;
    }

    console.log(`Rolling back database from version ${currentVersion} to ${targetVersion}`);

    // Apply rollbacks in reverse order
    const reversedMigrations = [...migrations].reverse();
    
    for (const migration of reversedMigrations) {
      if (migration.version <= currentVersion && migration.version > targetVersion) {
        if (!migration.down) {
          throw new Error(`No rollback defined for migration ${migration.version}`);
        }

        console.log(`Rolling back migration ${migration.version}: ${migration.description}`);
        
        try {
          migration.down(this.db);
          
          // Remove migration record
          this.db.run('DELETE FROM schema_migrations WHERE version = ?', [migration.version]);
          
          console.log(`Migration ${migration.version} rolled back successfully`);
        } catch (error) {
          console.error(`Error rolling back migration ${migration.version}:`, error);
          throw error;
        }
      }
    }

    console.log(`Database rolled back to version ${targetVersion}`);
  }

  async getPendingMigrations(): Promise<Migration[]> {
    const currentVersion = await this.getCurrentVersion();
    return migrations.filter(m => m.version > currentVersion);
  }

  getMigrationHistory(): Array<{version: number, applied_at: string}> {
    try {
      const result = this.db.exec('SELECT version, applied_at FROM schema_migrations ORDER BY version');
      return result[0]?.values.map((row: any[]) => ({
        version: row[0] as number,
        applied_at: row[1] as string
      })) || [];
    } catch (error) {
      console.error('Error getting migration history:', error);
      return [];
    }
  }
}
