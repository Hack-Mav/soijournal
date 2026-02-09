import 'package:sqflite/sqflite.dart';

abstract class Migration {
  int get version;
  String get description;
  
  Future<void> up(Database db);
  Future<void> down(Database db);
}

class MigrationV1 extends Migration {
  @override
  int get version => 1;
  
  @override
  String get description => 'Initial database schema with encrypted fields';
  
  @override
  Future<void> up(Database db) async {
    // Create entries table
    await db.execute('''
      CREATE TABLE entries (
        id TEXT PRIMARY KEY,
        content_encrypted TEXT NOT NULL,
        mood TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )
    ''');

    // Create moods table
    await db.execute('''
      CREATE TABLE moods (
        id TEXT PRIMARY KEY,
        date TEXT NOT NULL UNIQUE,
        mood TEXT NOT NULL,
        created_at TEXT NOT NULL
      )
    ''');

    // Create settings table
    await db.execute('''
      CREATE TABLE settings (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        key TEXT NOT NULL UNIQUE,
        value_encrypted TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )
    ''');

    // Create audit_logs table
    await db.execute('''
      CREATE TABLE audit_logs (
        id TEXT PRIMARY KEY,
        timestamp TEXT NOT NULL,
        action TEXT NOT NULL,
        metadata_encrypted TEXT NOT NULL
      )
    ''');

    // Create sync_metadata table
    await db.execute('''
      CREATE TABLE sync_metadata (
        device_id TEXT PRIMARY KEY,
        vector_clock TEXT NOT NULL,
        last_sync_at TEXT
      )
    ''');

    // Create indexes
    await db.execute('CREATE INDEX idx_entries_created_at ON entries(created_at)');
    await db.execute('CREATE INDEX idx_entries_mood ON entries(mood)');
    await db.execute('CREATE INDEX idx_moods_date ON moods(date)');
    await db.execute('CREATE INDEX idx_audit_logs_timestamp ON audit_logs(timestamp)');
  }
  
  @override
  Future<void> down(Database db) async {
    await db.execute('DROP TABLE IF EXISTS entries');
    await db.execute('DROP TABLE IF EXISTS moods');
    await db.execute('DROP TABLE IF EXISTS settings');
    await db.execute('DROP TABLE IF EXISTS audit_logs');
    await db.execute('DROP TABLE IF EXISTS sync_metadata');
  }
}

class MigrationV2 extends Migration {
  @override
  int get version => 2;

  @override
  String get description => 'Align schema column names and add encrypted mood storage column';

  @override
  Future<void> up(Database db) async {
    await db.execute('''
      CREATE TABLE IF NOT EXISTS settings_v2 (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        key TEXT NOT NULL UNIQUE,
        value_encrypted TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )
    ''');

    final settingsColumns = await db.rawQuery('PRAGMA table_info(settings)');
    final hasValueEncrypted = settingsColumns.any((c) => c['name'] == 'value_encrypted');
    final hasValue = settingsColumns.any((c) => c['name'] == 'value');
    if (settingsColumns.isNotEmpty) {
      if (hasValueEncrypted) {
        await db.execute('''
          INSERT OR IGNORE INTO settings_v2 (id, key, value_encrypted, created_at, updated_at)
          SELECT id, key, value_encrypted, created_at, updated_at FROM settings
        ''');
      } else if (hasValue) {
        await db.execute('''
          INSERT OR IGNORE INTO settings_v2 (id, key, value_encrypted, created_at, updated_at)
          SELECT id, key, value, created_at, updated_at FROM settings
        ''');
      }
      await db.execute('DROP TABLE IF EXISTS settings');
    }
    await db.execute('ALTER TABLE settings_v2 RENAME TO settings');

    await db.execute('''
      CREATE TABLE IF NOT EXISTS audit_logs_v2 (
        id TEXT PRIMARY KEY,
        timestamp TEXT NOT NULL,
        action TEXT NOT NULL,
        metadata_encrypted TEXT NOT NULL
      )
    ''');

    final auditColumns = await db.rawQuery('PRAGMA table_info(audit_logs)');
    final hasMetadataEncrypted = auditColumns.any((c) => c['name'] == 'metadata_encrypted');
    final hasMetadata = auditColumns.any((c) => c['name'] == 'metadata');
    if (auditColumns.isNotEmpty) {
      if (hasMetadataEncrypted) {
        await db.execute('''
          INSERT OR IGNORE INTO audit_logs_v2 (id, timestamp, action, metadata_encrypted)
          SELECT id, timestamp, action, metadata_encrypted FROM audit_logs
        ''');
      } else if (hasMetadata) {
        await db.execute('''
          INSERT OR IGNORE INTO audit_logs_v2 (id, timestamp, action, metadata_encrypted)
          SELECT id, timestamp, action, metadata FROM audit_logs
        ''');
      }
      await db.execute('DROP TABLE IF EXISTS audit_logs');
    }
    await db.execute('ALTER TABLE audit_logs_v2 RENAME TO audit_logs');

    await db.execute('''
      CREATE TABLE IF NOT EXISTS moods_v2 (
        id TEXT PRIMARY KEY,
        date TEXT NOT NULL UNIQUE,
        mood_encrypted TEXT NOT NULL,
        created_at TEXT NOT NULL
      )
    ''');

    final moodColumns = await db.rawQuery('PRAGMA table_info(moods)');
    final hasMoodEncrypted = moodColumns.any((c) => c['name'] == 'mood_encrypted');
    final hasMood = moodColumns.any((c) => c['name'] == 'mood');
    if (moodColumns.isNotEmpty) {
      if (hasMoodEncrypted) {
        await db.execute('''
          INSERT OR IGNORE INTO moods_v2 (id, date, mood_encrypted, created_at)
          SELECT id, date, mood_encrypted, created_at FROM moods
        ''');
      } else if (hasMood) {
        await db.execute('''
          INSERT OR IGNORE INTO moods_v2 (id, date, mood_encrypted, created_at)
          SELECT id, date, mood, created_at FROM moods
        ''');
      }
      await db.execute('DROP TABLE IF EXISTS moods');
    }
    await db.execute('ALTER TABLE moods_v2 RENAME TO moods');

    await db.execute('CREATE INDEX IF NOT EXISTS idx_moods_date ON moods(date)');
    await db.execute('CREATE INDEX IF NOT EXISTS idx_audit_logs_timestamp ON audit_logs(timestamp)');
  }

  @override
  Future<void> down(Database db) async {
  }
}

class MigrationService {
  static final List<Migration> _migrations = [
    MigrationV1(),
    MigrationV2(),
  ];

  static Future<int> getCurrentVersion(Database db) async {
    try {
      // Create migrations table if it doesn't exist
      await db.execute('''
        CREATE TABLE IF NOT EXISTS schema_migrations (
          version INTEGER PRIMARY KEY,
          applied_at TEXT NOT NULL
        )
      ''');

      final result = await db.rawQuery('SELECT MAX(version) as version FROM schema_migrations');
      return result.first['version'] as int? ?? 0;
    } catch (error) {
      print('Error getting current version: $error');
      return 0;
    }
  }

  static Future<void> migrateTo(Database db, {int? targetVersion}) async {
    final currentVersion = await getCurrentVersion(db);
    final latestVersion = _migrations.map((m) => m.version).reduce((a, b) => a > b ? a : b);
    final version = targetVersion ?? latestVersion;

    if (currentVersion >= version) {
      print('Database is already at version $currentVersion');
      return;
    }

    print('Migrating database from version $currentVersion to $version');

    for (final migration in _migrations) {
      if (migration.version > currentVersion && migration.version <= version) {
        print('Applying migration ${migration.version}: ${migration.description}');
        
        try {
          await migration.up(db);
          
          // Record migration
          await db.execute('''
            INSERT INTO schema_migrations (version, applied_at)
            VALUES (?, ?)
          ''', [migration.version, DateTime.now().toIso8601String()]);
          
          print('Migration ${migration.version} applied successfully');
        } catch (error) {
          print('Error applying migration ${migration.version}: $error');
          rethrow;
        }
      }
    }

    print('Database migrated to version $version');
  }

  static Future<void> rollbackTo(Database db, int targetVersion) async {
    final currentVersion = await getCurrentVersion(db);

    if (currentVersion <= targetVersion) {
      print('Database is already at or before version $targetVersion');
      return;
    }

    print('Rolling back database from version $currentVersion to $targetVersion');

    // Apply rollbacks in reverse order
    final reversedMigrations = List<Migration>.from(_migrations.reversed);
    
    for (final migration in reversedMigrations) {
      if (migration.version <= currentVersion && migration.version > targetVersion) {
        print('Rolling back migration ${migration.version}: ${migration.description}');
        
        try {
          await migration.down(db);
          
          // Remove migration record
          await db.execute('DELETE FROM schema_migrations WHERE version = ?', [migration.version]);
          
          print('Migration ${migration.version} rolled back successfully');
        } catch (error) {
          print('Error rolling back migration ${migration.version}: $error');
          rethrow;
        }
      }
    }

    print('Database rolled back to version $targetVersion');
  }

  static Future<List<Migration>> getPendingMigrations(Database db) async {
    final currentVersion = await getCurrentVersion(db);
    return _migrations.where((m) => m.version > currentVersion).toList();
  }

  static Future<List<Map<String, dynamic>>> getMigrationHistory(Database db) async {
    try {
      return await db.rawQuery(
        'SELECT version, applied_at FROM schema_migrations ORDER BY version'
      );
    } catch (error) {
      print('Error getting migration history: $error');
      return [];
    }
  }

  static int getLatestVersion() {
    return _migrations.map((m) => m.version).reduce((a, b) => a > b ? a : b);
  }
}
