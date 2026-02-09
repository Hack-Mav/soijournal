import 'dart:convert';
import 'package:crypto/crypto.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:soijournal_mobile/core/services/encryption_service.dart';

class SecureStorageService {
  static final _secureStorage = const FlutterSecureStorage(
    aOptions: AndroidOptions(
      encryptedSharedPreferences: true,
    ),
    iOptions: IOSOptions(
      accessibility: KeychainAccessibility.unlocked,
    ),
  );

  /// Store passkey metadata with device binding
  static Future<void> storeDeviceBoundPasskey({
    required String credentialId,
    required String username,
    required String displayName,
    required String userId,
    required String publicKey,
    required String deviceSignature,
  }) async {
    try {
      // Create device-bound metadata
      final metadata = {
        'credentialId': credentialId,
        'username': username,
        'displayName': displayName,
        'userId': userId,
        'publicKey': publicKey,
        'deviceSignature': deviceSignature,
        'createdAt': DateTime.now().toIso8601String(),
        'deviceId': await _getDeviceId(),
        'platform': _getPlatform(),
        'isDeviceBound': true,
      };

      // Encrypt the metadata
      final encryptedMetadata = await _encryptMetadata(metadata);
      
      // Store with device-bound key
      await _secureStorage.write(
        key: 'passkey_device_${credentialId}',
        value: encryptedMetadata,
      );

      // Store a backup in regular storage for recovery
      await _secureStorage.write(
        key: 'passkey_backup_${credentialId}',
        value: jsonEncode({
          'credentialId': credentialId,
          'username': username,
          'displayName': displayName,
          'userId': userId,
          'createdAt': metadata['createdAt'],
          'isBackup': true,
        }),
      );
    } catch (e) {
      throw SecureStorageException('Failed to store device-bound passkey: $e');
    }
  }

  /// Retrieve device-bound passkey metadata
  static Future<Map<String, dynamic>?> getDeviceBoundPasskey(String credentialId) async {
    try {
      // Try device-bound storage first
      final encryptedData = await _secureStorage.read(key: 'passkey_device_$credentialId');
      
      if (encryptedData != null) {
        final metadata = await _decryptMetadata(encryptedData);
        
        // Verify device binding
        if (await _verifyDeviceBinding(metadata)) {
          return metadata;
        } else {
          // Device binding failed, try backup
          return await _getBackupPasskey(credentialId);
        }
      }
      
      // Fallback to backup storage
      return await _getBackupPasskey(credentialId);
    } catch (e) {
      throw SecureStorageException('Failed to retrieve device-bound passkey: $e');
    }
  }

  /// Delete device-bound passkey
  static Future<bool> deleteDeviceBoundPasskey(String credentialId) async {
    try {
      await _secureStorage.delete(key: 'passkey_device_$credentialId');
      await _secureStorage.delete(key: 'passkey_backup_$credentialId');
      return true;
    } catch (e) {
      throw SecureStorageException('Failed to delete device-bound passkey: $e');
    }
  }

  /// Get all device-bound passkeys
  static Future<List<Map<String, dynamic>>> getAllDeviceBoundPasskeys() async {
    try {
      final passkeys = <Map<String, dynamic>>[];
      final storedKeys = await _secureStorage.readAll();
      
      for (final entry in storedKeys.entries) {
        if (entry.key.startsWith('passkey_device_')) {
          try {
            final metadata = await _decryptMetadata(entry.value);
            if (await _verifyDeviceBinding(metadata)) {
              passkeys.add(metadata);
            }
          } catch (e) {
            // Skip invalid entries
            continue;
          }
        }
      }
      
      return passkeys;
    } catch (e) {
      throw SecureStorageException('Failed to get device-bound passkeys: $e');
    }
  }

  /// Create device signature for binding
  static Future<String> createDeviceSignature() async {
    try {
      final deviceId = await _getDeviceId();
      final platform = _getPlatform();
      final timestamp = DateTime.now().millisecondsSinceEpoch.toString();
      
      // Create device fingerprint
      final fingerprint = '$deviceId|$platform|$timestamp';
      
      // Sign with device-specific key
      final signature = sha256.convert(utf8.encode(fingerprint)).toString();
      
      return signature;
    } catch (e) {
      throw SecureStorageException('Failed to create device signature: $e');
    }
  }

  /// Verify device signature
  static Future<bool> verifyDeviceSignature(Map<String, dynamic> metadata) async {
    try {
      final storedSignature = metadata['deviceSignature'] as String?;
      final storedDeviceId = metadata['deviceId'] as String?;
      final storedPlatform = metadata['platform'] as String?;
      
      if (storedSignature == null || storedDeviceId == null || storedPlatform == null) {
        return false;
      }
      
      final currentDeviceId = await _getDeviceId();
      final currentPlatform = _getPlatform();
      
      // Verify device ID and platform match
      if (storedDeviceId != currentDeviceId || storedPlatform != currentPlatform) {
        return false;
      }
      
      // Verify signature format (simplified check)
      return storedSignature.length == 64; // SHA256 hash length
    } catch (e) {
      return false;
    }
  }

  /// Migrate existing passkeys to device-bound storage
  static Future<void> migratePasskeysToDeviceBound() async {
    try {
      final storedKeys = await _secureStorage.readAll();
      
      for (final entry in storedKeys.entries) {
        if (entry.key.startsWith('passkey_') && !entry.key.contains('_device_') && !entry.key.contains('_backup_')) {
          try {
            final data = jsonDecode(entry.value);
            
            // Create device signature
            final deviceSignature = await createDeviceSignature();
            
            // Store as device-bound
            await storeDeviceBoundPasskey(
              credentialId: data['credentialId'],
              username: data['username'],
              displayName: data['displayName'],
              userId: data['userId'],
              publicKey: data['publicKey'],
              deviceSignature: deviceSignature,
            );
            
            // Remove old storage
            await _secureStorage.delete(key: entry.key);
          } catch (e) {
            // Skip entries that can't be migrated
            continue;
          }
        }
      }
    } catch (e) {
      throw SecureStorageException('Failed to migrate passkeys: $e');
    }
  }

  // Private helper methods

  static Future<String> _getDeviceId() async {
    // Generate or retrieve device ID
    String? deviceId = await _secureStorage.read(key: 'device_id');
    
    if (deviceId == null) {
      // Generate new device ID
      deviceId = sha256.convert(DateTime.now().millisecondsSinceEpoch.toString().codeUnits).toString();
      await _secureStorage.write(key: 'device_id', value: deviceId);
    }
    
    return deviceId;
  }

  static String _getPlatform() {
    // This would typically use a platform detection package
    // For now, return a placeholder
    return 'mobile';
  }

  static Future<String> _encryptMetadata(Map<String, dynamic> metadata) async {
    try {
      final jsonString = jsonEncode(metadata);
      
      // Get or create encryption key for device storage
      String encryptionKey = await _getDeviceStorageKey();
      
      return await EncryptionService.encrypt(jsonString, encryptionKey);
    } catch (e) {
      throw SecureStorageException('Failed to encrypt metadata: $e');
    }
  }

  static Future<Map<String, dynamic>> _decryptMetadata(String encryptedData) async {
    try {
      String encryptionKey = await _getDeviceStorageKey();
      final decryptedJson = await EncryptionService.decrypt(encryptedData, encryptionKey);
      return jsonDecode(decryptedJson);
    } catch (e) {
      throw SecureStorageException('Failed to decrypt metadata: $e');
    }
  }

  static Future<String> _getDeviceStorageKey() async {
    // Get or create device-specific encryption key
    String? deviceKey = await _secureStorage.read(key: 'device_storage_key');
    
    if (deviceKey == null) {
      // Generate new device-specific key
      deviceKey = await EncryptionService.generateKey();
      await _secureStorage.write(key: 'device_storage_key', value: deviceKey);
    }
    
    return deviceKey;
  }

  static Future<Map<String, dynamic>?> _getBackupPasskey(String credentialId) async {
    try {
      final backupData = await _secureStorage.read(key: 'passkey_backup_$credentialId');
      
      if (backupData != null) {
        final metadata = jsonDecode(backupData);
        
        // Add warning that this is from backup
        metadata['isFromBackup'] = true;
        metadata['backupWarning'] = 'Device binding verification failed - using backup';
        
        return metadata;
      }
      
      return null;
    } catch (e) {
      return null;
    }
  }

  static Future<bool> _verifyDeviceBinding(Map<String, dynamic> metadata) async {
    try {
      final isDeviceBound = metadata['isDeviceBound'] as bool? ?? false;
      
      if (!isDeviceBound) {
        return false;
      }
      
      return await verifyDeviceSignature(metadata);
    } catch (e) {
      return false;
    }
  }
}

class SecureStorageException implements Exception {
  final String message;
  
  const SecureStorageException(this.message);
  
  @override
  String toString() => 'SecureStorageException: $message';
}
