import 'dart:convert';
import 'dart:io';
import 'package:path/path.dart';
import 'package:path_provider/path_provider.dart';
import 'package:sqflite/sqflite.dart';
import 'package:soijournal_mobile/core/models/journal_entry.dart';
import 'package:soijournal_mobile/core/models/mood_entry.dart';
import 'package:soijournal_mobile/core/models/sync_task.dart';
import 'package:soijournal_mobile/core/services/encryption_service.dart';
import 'package:soijournal_mobile/core/services/migration_service.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:uuid/uuid.dart';

class DatabaseService {
  static Database? _database;
  static const String _databaseName = 'soljournal.db';
  static const int _databaseVersion = 2;
  static const Uuid _uuid = Uuid();

  static Future<List<SyncTask>> getPendingSyncTasks() async {
    final db = _database;
    if (db == null) return [];
    
    final List<Map<String, dynamic>> maps = await db.query(
      'sync_tasks',
      where: 'status = ?',
      whereArgs: ['pending'],
      orderBy: 'priority DESC, created_at ASC',
    );
    return List.generate(maps.length, (i) => SyncTask.fromJson(maps[i]));
  }

  static Future<List<SyncTask>> getCompletedSyncTasks() async {
    final db = _database;
    if (db == null) return [];
    
    final List<Map<String, dynamic>> maps = await db.query(
      'sync_tasks',
      where: 'status = ?',
      whereArgs: ['completed'],
      orderBy: 'executed_at DESC',
    );
    return List.generate(maps.length, (i) => SyncTask.fromJson(maps[i]));
  }

  static Future<List<SyncTask>> getFailedSyncTasks() async {
    final db = _database;
    if (db == null) return [];
    
    final List<Map<String, dynamic>> maps = await db.query(
      'sync_tasks',
      where: 'status = ?',
      whereArgs: ['failed'],
      orderBy: 'executed_at DESC',
    );
    return List.generate(maps.length, (i) => SyncTask.fromJson(maps[i]));
  }

  static Future<int> getTotalSyncTasks() async {
    final db = _database;
    if (db == null) return 0;
    
    final result = await db.rawQuery('SELECT COUNT(*) FROM sync_tasks');
    return Sqflite.firstIntValue(result) ?? 0;
  }

  static Future<DateTime?> getLastSyncTime() async {
    final db = _database;
    if (db == null) return null;
    
    final List<Map<String, dynamic>> maps = await db.query(
      'sync_tasks',
      columns: ['executed_at'],
      where: 'status = ? AND executed_at IS NOT NULL',
      whereArgs: ['completed'],
      orderBy: 'executed_at DESC',
      limit: 1,
    );
    if (maps.isNotEmpty) {
      return DateTime.parse(maps.first['executed_at']);
    }
    return null;
  }

  static Future<List<JournalEntry>> getOfflineJournalEntries() async {
    final db = _database;
    if (db == null) return [];
    
    final List<Map<String, dynamic>> maps = await db.query(
      'journal_entries',
      where: 'sync_status = ?',
      whereArgs: ['pending'],
      orderBy: 'created_at DESC',
    );
    return List.generate(maps.length, (i) {
      return JournalEntry(
        id: maps[i]['id'],
        contentEncrypted: maps[i]['content'] ?? '',
        createdAt: DateTime.parse(maps[i]['created_at']),
        updatedAt: maps[i]['updated_at'] != null 
            ? DateTime.parse(maps[i]['updated_at']) 
            : DateTime.parse(maps[i]['created_at']),
      );
    });
  }

  static Future<void> initialize({String? password}) async {
    if (_database != null) return;
    
    final documentsDirectory = await getApplicationDocumentsDirectory();
    final path = join(documentsDirectory.path, _databaseName);
    
    // For now, we store the password but don't use it directly
    // Full database encryption would require SQLCipher
    await _getDatabasePassword();
    
    // Open database with standard sqflite
    _database = await openDatabase(
      path,
      version: _databaseVersion,
      onCreate: _onCreate,
      onConfigure: _onConfigure,
      onUpgrade: _onUpgrade,
    );
    
    // For now, we'll handle encryption at the data level
    // Note: Full database encryption would require SQLCipher
  }

  static Future<void> _onConfigure(Database db) async {
    // Enable WAL mode for performance
    await db.execute('PRAGMA journal_mode = WAL;');
    // Optimize for performance
    await db.execute('PRAGMA synchronous = NORMAL;');
    await db.execute('PRAGMA cache_size = 10000;');
    await db.execute('PRAGMA temp_store = MEMORY;');
    await db.execute('PRAGMA mmap_size = 268435456;'); // 256MB memory mapping
  }

  static Database _getConnection() {
    if (_database == null) {
      throw StateError('Database not initialized. Call initialize() first.');
    }
    return _database!;
  }

  static Future<T> transaction<T>(Future<T> Function(Transaction txn) action) async {
    final db = _getConnection();
    return await db.transaction(action);
  }

  static Future<void> _onCreate(Database db, int version) async {
    // Use migration system instead of hardcoded schema
    await MigrationService.migrateTo(db);
  }

  static Future<void> _onUpgrade(Database db, int oldVersion, int newVersion) async {
    // Use migration system for upgrades
    await MigrationService.migrateTo(db, targetVersion: newVersion);
  }

  // Entry operations
  static Future<String> createEntry(JournalEntry entry) async {
    return await transaction((txn) async {
      // Encrypt the content using the encryption service
      final encryptedContent = await EncryptionService.encryptEntry(entry.id, entry.contentEncrypted);
      
      // Create a copy with encrypted content for database storage
      final encryptedEntry = entry.copyWith(contentEncrypted: encryptedContent);
      
      await txn.insert('entries', encryptedEntry.toMap());
      await _logAuditAction('entry_created', {'entry_id': entry.id});
      return entry.id;
    });
  }

  static Future<JournalEntry?> getEntry(String id) async {
    final db = _getConnection();
    final maps = await db.query(
      'entries',
      where: 'id = ?',
      whereArgs: [id],
      limit: 1,
    );

    if (maps.isEmpty) return null;

    // Create entry with encrypted content
    final encryptedEntry = JournalEntry.fromMap(maps.first);
    
    // Decrypt the content
    final decryptedContent = await EncryptionService.decryptEntry(id, encryptedEntry.contentEncrypted);
    
    // Return entry with decrypted content
    return encryptedEntry.copyWith(contentEncrypted: decryptedContent);
  }

  static Future<List<JournalEntry>> getAllEntries() async {
    final db = _database!;
    final maps = await db.query(
      'entries',
      orderBy: 'created_at DESC',
    );
    
    final entries = <JournalEntry>[];
    
    for (final map in maps) {
      // Create entry with encrypted content
      final encryptedEntry = JournalEntry.fromMap(map);
      
      // Decrypt the content
      final decryptedContent = await EncryptionService.decryptEntry(encryptedEntry.id, encryptedEntry.contentEncrypted);
      
      // Add entry with decrypted content
      entries.add(encryptedEntry.copyWith(contentEncrypted: decryptedContent));
    }
    
    return entries;
  }

  static Future<List<JournalEntry>> getEntriesByDateRange(
    DateTime startDate,
    DateTime endDate,
  ) async {
    final db = _database!;
    final maps = await db.query(
      'entries',
      where: 'created_at BETWEEN ? AND ?',
      whereArgs: [startDate.toIso8601String(), endDate.toIso8601String()],
      orderBy: 'created_at DESC',
    );
    
    return List.generate(maps.length, (i) {
      return JournalEntry.fromMap(maps[i]);
    });
  }

  static Future<List<JournalEntry>> searchEntries(String query) async {
    final db = _database!;
    final maps = await db.query(
      'entries',
      where: 'content LIKE ?',
      whereArgs: ['%$query%'],
      orderBy: 'created_at DESC',
    );
    
    return List.generate(maps.length, (i) {
      return JournalEntry.fromMap(maps[i]);
    });
  }

  static Future<int> updateEntry(JournalEntry entry) async {
    final db = _database!;
    final result = await db.update(
      'entries',
      entry.toMap(),
      where: 'id = ?',
      whereArgs: [entry.id],
    );
    await _logAuditAction('entry_updated', {'entry_id': entry.id});
    return result;
  }

  static Future<int> deleteEntry(String id) async {
    final db = _database!;
    final result = await db.delete(
      'entries',
      where: 'id = ?',
      whereArgs: [id],
    );
    await _logAuditAction('entry_deleted', {'entry_id': id});
    return result;
  }

  // Mood operations
  static Future<String> createMoodEntry(MoodEntry mood) async {
    return await transaction((txn) async {
      final id = mood.id.isEmpty ? _uuid.v4() : mood.id;
      final encryptedMood = await EncryptionService.encrypt(
        mood.mood,
        await EncryptionService.getDatabaseKey(),
      );

      final row = {
        'id': id,
        'date': mood.date,
        'mood_encrypted': encryptedMood,
        'created_at': mood.createdAt.toIso8601String(),
      };

      await txn.insert(
        'moods',
        row,
        conflictAlgorithm: ConflictAlgorithm.replace,
      );
      await _logAuditAction('mood_created', {'date': mood.date});
      return id;
    });
  }

  static Future<MoodEntry?> getMoodByDate(String date) async {
    final db = _database!;
    final maps = await db.query(
      'moods',
      where: 'date = ?',
      whereArgs: [date],
    );
    
    if (maps.isNotEmpty) {
      final map = maps.first;
      final encryptedMood = map['mood_encrypted'] as String?;
      final moodValue = encryptedMood == null
          ? (map['mood'] as String? ?? '')
          : await EncryptionService.decrypt(
              encryptedMood,
              await EncryptionService.getDatabaseKey(),
            );

      return MoodEntry.fromMap({...map, 'mood': moodValue});
    }
    return null;
  }

  static Future<List<MoodEntry>> getAllMoods() async {
    final db = _database!;
    final maps = await db.query(
      'moods',
      orderBy: 'date DESC',
    );
    
    final moods = <MoodEntry>[];

    for (final map in maps) {
      final encryptedMood = map['mood_encrypted'] as String?;
      final moodValue = encryptedMood == null
          ? (map['mood'] as String? ?? '')
          : await EncryptionService.decrypt(
              encryptedMood,
              await EncryptionService.getDatabaseKey(),
            );

      moods.add(MoodEntry.fromMap({...map, 'mood': moodValue}));
    }

    return moods;
  }

  // Settings operations
  static Future<void> setSetting(String key, dynamic value) async {
    final db = _database!;
    final encryptedValue = await EncryptionService.encrypt(jsonEncode(value), await EncryptionService.getDatabaseKey());
    
    await db.insert(
      'settings',
      {
        'key': key,
        'value_encrypted': encryptedValue,
        'created_at': DateTime.now().toIso8601String(),
        'updated_at': DateTime.now().toIso8601String(),
      },
      conflictAlgorithm: ConflictAlgorithm.replace,
    );
  }

  static Future<dynamic> getSetting(String key) async {
    final db = _database!;
    final maps = await db.query(
      'settings',
      where: 'key = ?',
      whereArgs: [key],
    );
    
    if (maps.isNotEmpty) {
      final encryptedValue = maps.first['value_encrypted'] as String;
      final decryptedValue = await EncryptionService.decrypt(encryptedValue, await EncryptionService.getDatabaseKey());
      return jsonDecode(decryptedValue);
    }
    return null;
  }

  // Audit logging
  static Future<void> _logAuditAction(String action, Map<String, dynamic> metadata) async {
    final db = _database!;
    final encryptedMetadata = await EncryptionService.encrypt(
      jsonEncode(metadata),
      await EncryptionService.getDatabaseKey(),
    );

    await db.insert('audit_logs', {
      'id': DateTime.now().millisecondsSinceEpoch.toString(),
      'timestamp': DateTime.now().toIso8601String(),
      'action': action,
      'metadata_encrypted': encryptedMetadata,
    });
  }

  // Sync metadata operations
  static Future<void> updateSyncMetadata(String deviceId, Map<String, dynamic> metadata) async {
    final db = _database!;
    await db.insert(
      'sync_metadata',
      {
        'device_id': deviceId,
        ...metadata,
      },
      conflictAlgorithm: ConflictAlgorithm.replace,
    );
  }

  static Future<Map<String, dynamic>?> getSyncMetadata(String deviceId) async {
    final db = _database!;
    final maps = await db.query(
      'sync_metadata',
      where: 'device_id = ?',
      whereArgs: [deviceId],
    );
    
    if (maps.isNotEmpty) {
      return maps.first;
    }
    return null;
  }

  // Database maintenance
  static Future<void> backup() async {
    final documentsDirectory = await getApplicationDocumentsDirectory();
    final backupPath = join(documentsDirectory.path, 'backups');
    
    await Directory(backupPath).create(recursive: true);
    
    final timestamp = DateTime.now().millisecondsSinceEpoch;
    final backupFile = File(join(backupPath, 'soljournal_backup_$timestamp.db'));
    
    final originalFile = File(join(documentsDirectory.path, _databaseName));
    await originalFile.copy(backupFile.path);
    
    await _logAuditAction('backup_created', {'backup_path': backupFile.path});
  }

  static Future<void> close() async {
    if (_database != null) {
      await _database!.close();
      _database = null;
    }
  }

  // Database password management
  static Future<String> _getDatabasePassword() async {
    const secureStorage = FlutterSecureStorage();
    
    // Try to get existing password
    String? password = await secureStorage.read(key: 'db_password');
    
    if (password == null) {
      // Generate a new secure password if none exists
      password = _generateSecurePassword();
      await secureStorage.write(key: 'db_password', value: password);
    }
    
    return password;
  }

  static String _generateSecurePassword() {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#\$%^&*()_+-=[]{}|;:,.<>?';
    final random = DateTime.now().millisecondsSinceEpoch;
    final password = List.generate(32, (index) {
      return chars[(random + index) % chars.length];
    }).join('');
    return password;
  }

  static Future<void> changeDatabasePassword(String newPassword) async {
    const secureStorage = FlutterSecureStorage();
    await secureStorage.write(key: 'db_password', value: newPassword);
    
    // Reinitialize database with new password
    await close();
    await initialize(password: newPassword);
  }

  static Future<bool> validateDatabasePassword(String password) async {
    try {
      // For standard sqflite, we just validate the password format
      // Full database validation would require SQLCipher
      if (password.isEmpty || password.length < 8) {
        return false;
      }
      return true;
    } catch (e) {
      return false;
    }
  }
}
