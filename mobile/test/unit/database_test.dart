import 'package:flutter_test/flutter_test.dart';
import 'package:soijournal_mobile/core/services/database_service.dart';
import 'package:soijournal_mobile/core/models/journal_entry.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

// Mock equals function to avoid conflict with path package
void expectEquals(dynamic actual, dynamic expected) {
  expect(actual, equals(expected));
}

void main() {
  group('SQLCipher Integration Tests', () {
    const FlutterSecureStorage secureStorage = FlutterSecureStorage();

    setUpAll(() async {
      // Initialize Flutter for testing
      TestWidgetsFlutterBinding.ensureInitialized();
    });

    setUp(() async {
      // Clean up any existing test database
      await secureStorage.delete(key: 'db_password');
    });

    tearDown(() async {
      // Close database connection and clean up
      await DatabaseService.close();
    });

    test('should initialize database with encryption', () async {
      // Test that database initializes without errors
      expect(() async => await DatabaseService.initialize(), returnsNormally);
    });

    test('should create and retrieve journal entry with encryption', () async {
      await DatabaseService.initialize();
      
      final entry = JournalEntry(
        id: 'test-entry-1',
        contentEncrypted: 'encrypted_test_content',
        mood: 'happy',
        createdAt: DateTime.now(),
        updatedAt: DateTime.now(),
      );

      // Create entry
      await DatabaseService.createEntry(entry);
      
      // Retrieve entry
      final retrievedEntry = await DatabaseService.getEntry('test-entry-1');
      
      expect(retrievedEntry, isNotNull);
      expect(retrievedEntry!.id, 'test-entry-1');
      expect(retrievedEntry.contentEncrypted, 'encrypted_test_content');
      expect(retrievedEntry.mood, 'happy');
    });

    test('should generate and store secure database password', () async {
      await DatabaseService.initialize();
      
      // Verify password was generated and stored
      final password = await secureStorage.read(key: 'db_password');
      expect(password, isNotNull);
      expect(password!.length, 32);
      
      // Verify password contains valid characters
      const validChars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#\$%^&*()_+-=[]{}|;:,.<>?';
      for (final char in password.split('')) {
        expect(validChars.contains(char), isTrue);
      }
    });

    test('should validate database password correctly', () async {
      await DatabaseService.initialize();
      
      // Get the correct password
      const secureStorage = FlutterSecureStorage();
      final correctPassword = await secureStorage.read(key: 'db_password');
      
      // Test correct password
      final isValid = await DatabaseService.validateDatabasePassword(correctPassword!);
      expect(isValid, isTrue);
      
      // Test incorrect password
      final isInvalid = await DatabaseService.validateDatabasePassword('wrongpassword');
      expect(isInvalid, isFalse);
    });

    test('should change database password', () async {
      await DatabaseService.initialize();
      
      // Create initial entry
      final entry = JournalEntry(
        id: 'test-entry-2',
        contentEncrypted: 'encrypted_content_for_password_change',
        mood: 'neutral',
        createdAt: DateTime.now(),
        updatedAt: DateTime.now(),
      );
      await DatabaseService.createEntry(entry);
      
      // Change password
      const newPassword = 'newSecurePassword123!';
      await DatabaseService.changeDatabasePassword(newPassword);
      
      // Verify new password works
      final isValid = await DatabaseService.validateDatabasePassword(newPassword);
      expect(isValid, isTrue);
      
      // Verify entry is still accessible
      final retrievedEntry = await DatabaseService.getEntry('test-entry-2');
      expect(retrievedEntry, isNotNull);
      expect(retrievedEntry!.contentEncrypted, 'encrypted_content_for_password_change');
    });

    test('should handle encrypted settings', () async {
      await DatabaseService.initialize();
      
      // Test setting and getting encrypted values
      await DatabaseService.setSetting('test_key', {'secret': 'encrypted_data'});
      final retrievedValue = await DatabaseService.getSetting('test_key');
      
      expect(retrievedValue, isNotNull);
      expect(retrievedValue['secret'], 'encrypted_data');
    });

    test('should maintain database integrity across operations', () async {
      await DatabaseService.initialize();
      
      // Create multiple entries
      final entries = List.generate(5, (index) => JournalEntry(
        id: 'test-entry-$index',
        contentEncrypted: 'encrypted_content_$index',
        mood: ['happy', 'sad', 'neutral', 'excited', 'calm'][index],
        createdAt: DateTime.now().subtract(Duration(hours: index)),
        updatedAt: DateTime.now(),
      ));
      
      for (final entry in entries) {
        await DatabaseService.createEntry(entry);
      }
      
      // Retrieve all entries
      final allEntries = await DatabaseService.getAllEntries();
      expect(allEntries.length, 5);
      
      // Search entries
      final searchResults = await DatabaseService.searchEntries('encrypted_content');
      expect(searchResults.length, 5);
      
      // Update an entry
      final updatedEntry = entries[0].copyWith(
        contentEncrypted: 'updated_encrypted_content_0',
        updatedAt: DateTime.now(),
      );
      await DatabaseService.updateEntry(updatedEntry);
      
      final retrievedUpdated = await DatabaseService.getEntry('test-entry-0');
      expect(retrievedUpdated!.contentEncrypted, 'updated_encrypted_content_0');
      
      // Delete an entry
      await DatabaseService.deleteEntry('test-entry-1');
      final entriesAfterDelete = await DatabaseService.getAllEntries();
      expect(entriesAfterDelete.length, 4);
    });
  });
}
