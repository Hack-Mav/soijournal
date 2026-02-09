import 'dart:convert';
import 'dart:typed_data';
import 'package:crypto/crypto.dart';
import 'package:encrypt/encrypt.dart';
import 'package:argon2/argon2.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:uuid/uuid.dart';

class EncryptionService {
  static final _secureStorage = const FlutterSecureStorage();
  static final _uuid = const Uuid();
  static late Key _masterKey;
  static late Key _databaseKey;
  static final Map<String, Key> _entryKeys = {};

  static Future<void> initialize() async {
    // Initialize or retrieve master key
    await _initializeMasterKey();
    
    // Initialize database key
    await _initializeDatabaseKey();
  }

  static Future<void> _initializeMasterKey() async {
    final storedMasterKey = await _secureStorage.read(key: 'master_key');
    
    if (storedMasterKey != null) {
      _masterKey = Key.fromBase64(storedMasterKey);
    } else {
      // Generate new master key
      _masterKey = Key.fromSecureRandom(32);
      await _secureStorage.write(
        key: 'master_key',
        value: _masterKey.base64,
      );
    }
  }

  static Future<void> _initializeDatabaseKey() async {
    final storedDbKey = await _secureStorage.read(key: 'database_key');
    
    if (storedDbKey != null) {
      _databaseKey = Key.fromBase64(storedDbKey);
    } else {
      // Generate new database key
      _databaseKey = Key.fromSecureRandom(32);
      await _secureStorage.write(
        key: 'database_key',
        value: _databaseKey.base64,
      );
    }
  }

  static Future<String> deriveKeyFromPassphrase(String passphrase) async {
    final saltString = await _secureStorage.read(key: 'key_salt') ?? 
                      _uuid.v4();
    
    await _secureStorage.write(key: 'key_salt', value: saltString);
    final salt = Uint8List.fromList(saltString.codeUnits);
    
    final parameters = Argon2Parameters(
      Argon2Parameters.ARGON2_id,
      salt,
      version: Argon2Parameters.ARGON2_VERSION_13,
      iterations: 3,
      memoryPowerOf2: 16, // 65536 (64MB)
      lanes: 4, // parallelism
    );
    
    final argon2 = Argon2BytesGenerator();
    argon2.init(parameters);
    
    final passwordBytes = parameters.converter.convert(passphrase);
    final result = Uint8List(32);
    argon2.generateBytes(passwordBytes, result, 0, result.length);
    
    return base64.encode(result);
  }

  static Future<String> generateKey() async {
    final key = Key.fromSecureRandom(32);
    return key.base64;
  }

  static Future<String> encrypt(String plaintext, String keyBase64) async {
    try {
      final key = Key.fromBase64(keyBase64);
      final encrypter = Encrypter(AES(key, mode: AESMode.gcm));
      final iv = IV.fromSecureRandom(16);
      
      final encrypted = encrypter.encrypt(plaintext, iv: iv);
      
      // Store IV + encrypted data
      final combined = iv.bytes + encrypted.bytes;
      return base64.encode(combined);
    } catch (e) {
      throw EncryptionException('Failed to encrypt data: $e');
    }
  }

  static Future<String> decrypt(String encryptedData, String keyBase64) async {
    try {
      final key = Key.fromBase64(keyBase64);
      final combined = base64.decode(encryptedData);
      
      // Extract IV (first 16 bytes) and encrypted data
      final iv = IV(combined.sublist(0, 16));
      final encrypted = combined.sublist(16);
      
      final encrypter = Encrypter(AES(key, mode: AESMode.gcm));
      final decrypted = encrypter.decrypt(Encrypted(encrypted), iv: iv);
      
      return decrypted;
    } catch (e) {
      throw EncryptionException('Failed to decrypt data: $e');
    }
  }

  static Future<String> encryptEntry(String entryId, String content) async {
    // Get or create entry-specific key
    final entryKey = await _getOrCreateEntryKey(entryId);
    
    try {
      final encrypter = Encrypter(AES(entryKey, mode: AESMode.gcm));
      final iv = IV.fromSecureRandom(16);
      
      final encrypted = encrypter.encrypt(content, iv: iv);
      
      // Store IV + encrypted data
      final combined = iv.bytes + encrypted.bytes;
      return base64.encode(combined);
    } catch (e) {
      throw EncryptionException('Failed to encrypt entry: $e');
    }
  }

  static Future<String> decryptEntry(String entryId, String encryptedContent) async {
    final entryKey = await _getOrCreateEntryKey(entryId);
    
    try {
      final combined = base64.decode(encryptedContent);
      
      // Extract IV and encrypted data
      final iv = IV(combined.sublist(0, 16));
      final encrypted = combined.sublist(16);
      
      final encrypter = Encrypter(AES(entryKey, mode: AESMode.gcm));
      final decrypted = encrypter.decrypt(Encrypted(encrypted), iv: iv);
      
      return decrypted;
    } catch (e) {
      throw EncryptionException('Failed to decrypt entry: $e');
    }
  }

  static Future<String> encryptMedia(Uint8List mediaData) async {
    try {
      // Use AES-256-GCM for media encryption (XChaCha20 not available in encrypt package)
      final key = Key.fromSecureRandom(32);
      final iv = IV.fromSecureRandom(16);
      
      final encrypter = Encrypter(AES(key, mode: AESMode.gcm));
      final encrypted = encrypter.encryptBytes(mediaData, iv: iv);
      
      // Store key, iv, and encrypted data
      final result = {
        'key': key.base64,
        'iv': iv.base64,
        'data': base64.encode(encrypted.bytes),
      };
      
      return base64.encode(utf8.encode(jsonEncode(result)));
    } catch (e) {
      throw EncryptionException('Failed to encrypt media: $e');
    }
  }

  static Future<Uint8List> decryptMedia(String encryptedMedia) async {
    try {
      final decoded = jsonDecode(utf8.decode(base64.decode(encryptedMedia)));
      
      final key = Key.fromBase64(decoded['key']);
      final iv = IV.fromBase64(decoded['iv']);
      final encryptedData = base64.decode(decoded['data']);
      
      final encrypter = Encrypter(AES(key, mode: AESMode.gcm));
      final decrypted = encrypter.decryptBytes(Encrypted(encryptedData), iv: iv);
      
      return Uint8List.fromList(decrypted);
    } catch (e) {
      throw EncryptionException('Failed to decrypt media: $e');
    }
  }

  static Future<Key> _getOrCreateEntryKey(String entryId) async {
    if (_entryKeys.containsKey(entryId)) {
      return _entryKeys[entryId]!;
    }
    
    // Check if key exists in secure storage
    final storedKey = await _secureStorage.read(key: 'entry_key_$entryId');
    
    if (storedKey != null) {
      final key = Key.fromBase64(storedKey);
      _entryKeys[entryId] = key;
      return key;
    }
    
    // Generate new entry key
    final key = Key.fromSecureRandom(32);
    await _secureStorage.write(
      key: 'entry_key_$entryId',
      value: key.base64,
    );
    
    _entryKeys[entryId] = key;
    return key;
  }

  static Future<String> getDatabaseKey() async {
    return _databaseKey.base64;
  }

  static Future<String> hashPassword(String password) async {
    final bytes = utf8.encode(password);
    final digest = sha256.convert(bytes);
    return digest.toString();
  }

  static Future<bool> verifyPassword(String password, String hash) async {
    final computedHash = await hashPassword(password);
    return computedHash == hash;
  }

  static Future<void> changeMasterKey(String newPassphrase) async {
    // Derive new master key
    final newMasterKeyBase64 = await deriveKeyFromPassphrase(newPassphrase);
    final newMasterKey = Key.fromBase64(newMasterKeyBase64);
    
    // Re-encrypt database key with new master key
    // (This is a simplified version - in production, you'd want to re-encrypt all data)
    
    // Update stored master key
    await _secureStorage.write(
      key: 'master_key',
      value: newMasterKey.base64,
    );
    
    _masterKey = newMasterKey;
  }

  static Future<void> clearAllKeys() async {
    await _secureStorage.deleteAll();
    _entryKeys.clear();
  }

  // Utility methods for key generation
  static String generateSecureRandomKey(int length) {
    final key = Key.fromSecureRandom(length);
    return key.base64;
  }

  static Future<String> generateDeviceId() async {
    final deviceId = await _secureStorage.read(key: 'device_id');
    if (deviceId != null) {
      return deviceId;
    }
    
    final newDeviceId = _uuid.v4();
    await _secureStorage.write(key: 'device_id', value: newDeviceId);
    return newDeviceId;
  }
}

class EncryptionException implements Exception {
  final String message;
  
  const EncryptionException(this.message);
  
  @override
  String toString() => 'EncryptionException: $message';
}
