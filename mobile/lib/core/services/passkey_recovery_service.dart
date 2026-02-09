import 'dart:convert';
import 'dart:math';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:soijournal_mobile/core/services/encryption_service.dart';
import 'package:soijournal_mobile/core/services/secure_storage_service.dart';
import 'package:uuid/uuid.dart';

class PasskeyRecoveryService {
  static final _secureStorage = const FlutterSecureStorage();
  static const _uuid = Uuid();

  /// Generate recovery codes for a passkey
  static Future<List<String>> generateRecoveryCodes(String credentialId) async {
    try {
      final codes = <String>[];
      
      // Generate 10 recovery codes
      for (int i = 0; i < 10; i++) {
        final code = _generateRecoveryCode();
        codes.add(code);
      }
      
      // Store encrypted recovery codes
      final recoveryData = {
        'credentialId': credentialId,
        'codes': codes,
        'createdAt': DateTime.now().toIso8601String(),
        'usedCodes': <String>[],
      };
      
      final encryptedData = await _encryptRecoveryData(recoveryData);
      await _secureStorage.write(
        key: 'recovery_${credentialId}',
        value: encryptedData,
      );
      
      return codes;
    } catch (e) {
      throw PasskeyRecoveryException('Failed to generate recovery codes: $e');
    }
  }

  /// Get existing recovery codes for a passkey
  static Future<List<String>> getRecoveryCodes(String credentialId) async {
    try {
      final encryptedData = await _secureStorage.read(key: 'recovery_$credentialId');
      
      if (encryptedData == null) {
        return [];
      }
      
      final recoveryData = await _decryptRecoveryData(encryptedData);
      final usedCodes = recoveryData['usedCodes'] as List<String>? ?? [];
      
      // Return unused codes only
      final allCodes = recoveryData['codes'] as List<String>;
      return allCodes.where((code) => !usedCodes.contains(code)).toList();
    } catch (e) {
      throw PasskeyRecoveryException('Failed to get recovery codes: $e');
    }
  }

  /// Use a recovery code to restore passkey access
  static Future<bool> useRecoveryCode({
    required String credentialId,
    required String recoveryCode,
    required String newUsername,
    required String newDisplayName,
  }) async {
    try {
      final encryptedData = await _secureStorage.read(key: 'recovery_$credentialId');
      
      if (encryptedData == null) {
        throw PasskeyRecoveryException('No recovery data found for this passkey');
      }
      
      final recoveryData = await _decryptRecoveryData(encryptedData);
      final codes = recoveryData['codes'] as List<String>;
      final usedCodes = recoveryData['usedCodes'] as List<String>? ?? [];
      
      // Validate recovery code
      if (!codes.contains(recoveryCode) || usedCodes.contains(recoveryCode)) {
        throw PasskeyRecoveryException('Invalid or already used recovery code');
      }
      
      // Mark code as used
      usedCodes.add(recoveryCode);
      recoveryData['usedCodes'] = usedCodes;
      
      // Update recovery data
      final updatedEncryptedData = await _encryptRecoveryData(recoveryData);
      await _secureStorage.write(
        key: 'recovery_$credentialId',
        value: updatedEncryptedData,
      );
      
      // Create recovery backup
      await _createRecoveryBackup(credentialId, newUsername, newDisplayName);
      
      return true;
    } catch (e) {
      throw PasskeyRecoveryException('Failed to use recovery code: $e');
    }
  }

  /// Create a backup of passkey data for recovery
  static Future<String> createPasskeyBackup(String credentialId) async {
    try {
      // Get passkey metadata
      final passkeyData = await SecureStorageService.getDeviceBoundPasskey(credentialId);
      
      if (passkeyData == null) {
        throw PasskeyRecoveryException('Passkey not found');
      }
      
      // Create backup data
      final backupData = {
        'credentialId': credentialId,
        'username': passkeyData['username'],
        'displayName': passkeyData['displayName'],
        'userId': passkeyData['userId'],
        'publicKey': passkeyData['publicKey'],
        'createdAt': passkeyData['createdAt'],
        'backupCreatedAt': DateTime.now().toIso8601String(),
        'backupId': _uuid.v4(),
        'version': '1.0',
      };
      
      // Encrypt backup data
      final backupKey = await _generateBackupKey();
      final encryptedBackup = await EncryptionService.encrypt(
        jsonEncode(backupData),
        backupKey,
      );
      
      // Store backup
      await _secureStorage.write(
        key: 'backup_${credentialId}_${backupData['backupId']}',
        value: encryptedBackup,
      );
      
      // Return backup key for user to save
      return backupKey;
    } catch (e) {
      throw PasskeyRecoveryException('Failed to create passkey backup: $e');
    }
  }

  /// Restore passkey from backup
  static Future<bool> restoreFromBackup({
    required String backupKey,
    required String encryptedBackup,
    required String newUsername,
    required String newDisplayName,
  }) async {
    try {
      // Decrypt backup data
      final decryptedBackup = await EncryptionService.decrypt(encryptedBackup, backupKey);
      final backupData = jsonDecode(decryptedBackup);
      
      final credentialId = backupData['credentialId'];
      final userId = backupData['userId'];
      final publicKey = backupData['publicKey'];
      
      // Store restored passkey
      await SecureStorageService.storeDeviceBoundPasskey(
        credentialId: credentialId,
        username: newUsername,
        displayName: newDisplayName,
        userId: userId,
        publicKey: publicKey,
        deviceSignature: await SecureStorageService.createDeviceSignature(),
      );
      
      // Mark backup as used
      await _secureStorage.write(
        key: 'backup_used_${backupData['backupId']}',
        value: DateTime.now().toIso8601String(),
      );
      
      return true;
    } catch (e) {
      throw PasskeyRecoveryException('Failed to restore from backup: $e');
    }
  }

  /// Check if passkey has recovery options available
  static Future<Map<String, bool>> getRecoveryOptions(String credentialId) async {
    try {
      final recoveryData = await _secureStorage.read(key: 'recovery_$credentialId');
      final hasRecoveryCodes = recoveryData != null;
      
      final backupKeys = await _getBackupKeys(credentialId);
      final hasBackups = backupKeys.isNotEmpty;
      
      return {
        'recoveryCodes': hasRecoveryCodes,
        'backups': hasBackups,
        'deviceBinding': await _hasDeviceBinding(credentialId),
      };
    } catch (e) {
      return {
        'recoveryCodes': false,
        'backups': false,
        'deviceBinding': false,
      };
    }
  }

  /// Generate emergency recovery token
  static Future<String> generateEmergencyToken(String credentialId) async {
    try {
      final tokenData = {
        'credentialId': credentialId,
        'token': _uuid.v4(),
        'createdAt': DateTime.now().toIso8601String(),
        'expiresAt': DateTime.now().add(const Duration(days: 7)).toIso8601String(),
        'isEmergencyToken': true,
      };
      
      // Encrypt token data
      final encryptedToken = await _encryptRecoveryData(tokenData);
      await _secureStorage.write(
        key: 'emergency_${credentialId}',
        value: encryptedToken,
      );
      
      return tokenData['token'] as String;
    } catch (e) {
      throw PasskeyRecoveryException('Failed to generate emergency token: $e');
    }
  }

  /// Validate and use emergency token
  static Future<bool> useEmergencyToken(String token) async {
    try {
      // Find token in storage
      final allKeys = await _secureStorage.readAll();
      String? credentialId;
      String? encryptedToken;
      
      for (final entry in allKeys.entries) {
        if (entry.key.startsWith('emergency_')) {
          try {
            final tokenData = await _decryptRecoveryData(entry.value);
            if (tokenData['token'] == token) {
              credentialId = entry.key.replaceFirst('emergency_', '');
              encryptedToken = entry.value;
              break;
            }
          } catch (e) {
            continue;
          }
        }
      }
      
      if (credentialId == null || encryptedToken == null) {
        throw PasskeyRecoveryException('Invalid emergency token');
      }
      
      final tokenData = await _decryptRecoveryData(encryptedToken);
      final expiresAt = DateTime.parse(tokenData['expiresAt']);
      
      if (DateTime.now().isAfter(expiresAt)) {
        throw PasskeyRecoveryException('Emergency token has expired');
      }
      
      // Mark token as used
      await _secureStorage.delete(key: 'emergency_$credentialId');
      
      // Create full recovery access
      await _createFullRecoveryAccess(credentialId);
      
      return true;
    } catch (e) {
      throw PasskeyRecoveryException('Failed to use emergency token: $e');
    }
  }

  // Private helper methods

  static String _generateRecoveryCode() {
    final random = Random.secure();
    final bytes = List<int>.generate(8, (i) => random.nextInt(256));
    
    final code = base64.encode(bytes).toUpperCase();
    // Format as XXXX-XXXX-XXXX
    return '${code.substring(0, 4)}-${code.substring(4, 8)}-${code.substring(8, 12)}';
  }

  static Future<String> _encryptRecoveryData(Map<String, dynamic> data) async {
    final jsonString = jsonEncode(data);
    final recoveryKey = await _getRecoveryKey();
    return await EncryptionService.encrypt(jsonString, recoveryKey);
  }

  static Future<Map<String, dynamic>> _decryptRecoveryData(String encryptedData) async {
    final recoveryKey = await _getRecoveryKey();
    final decryptedJson = await EncryptionService.decrypt(encryptedData, recoveryKey);
    return jsonDecode(decryptedJson);
  }

  static Future<String> _getRecoveryKey() async {
    String? recoveryKey = await _secureStorage.read(key: 'recovery_master_key');
    
    if (recoveryKey == null) {
      recoveryKey = await EncryptionService.generateKey();
      await _secureStorage.write(key: 'recovery_master_key', value: recoveryKey);
    }
    
    return recoveryKey;
  }

  static Future<String> _generateBackupKey() async {
    return await EncryptionService.generateKey();
  }

  static Future<void> _createRecoveryBackup(String credentialId, String username, String displayName) async {
    try {
      // Get existing passkey data
      final passkeyData = await SecureStorageService.getDeviceBoundPasskey(credentialId);
      
      if (passkeyData != null) {
        // Create recovery backup
        final backupData = {
          'credentialId': credentialId,
          'username': username,
          'displayName': displayName,
          'userId': passkeyData['userId'],
          'publicKey': passkeyData['publicKey'],
          'createdAt': passkeyData['createdAt'],
          'recoveryCreatedAt': DateTime.now().toIso8601String(),
          'recoveryId': _uuid.v4(),
          'isRecoveryBackup': true,
        };
        
        // Store recovery backup
        await _secureStorage.write(
          key: 'recovery_backup_${credentialId}',
          value: jsonEncode(backupData),
        );
      }
    } catch (e) {
      // Don't throw - recovery backup is optional
    }
  }

  static Future<List<String>> _getBackupKeys(String credentialId) async {
    final backupKeys = <String>[];
    final allKeys = await _secureStorage.readAll();
    
    for (final key in allKeys.keys) {
      if (key.startsWith('backup_${credentialId}_') && !key.contains('_used')) {
        backupKeys.add(key);
      }
    }
    
    return backupKeys;
  }

  static Future<bool> _hasDeviceBinding(String credentialId) async {
    try {
      final passkeyData = await SecureStorageService.getDeviceBoundPasskey(credentialId);
      return passkeyData != null && passkeyData['isDeviceBound'] == true;
    } catch (e) {
      return false;
    }
  }

  static Future<void> _createFullRecoveryAccess(String credentialId) async {
    try {
      final recoveryAccess = {
        'credentialId': credentialId,
        'fullAccessGranted': true,
        'grantedAt': DateTime.now().toIso8601String(),
        'expiresAt': DateTime.now().add(const Duration(hours: 24)).toIso8601String(),
      };
      
      await _secureStorage.write(
        key: 'full_recovery_$credentialId',
        value: jsonEncode(recoveryAccess),
      );
    } catch (e) {
      throw PasskeyRecoveryException('Failed to create full recovery access: $e');
    }
  }
}

class PasskeyRecoveryException implements Exception {
  final String message;
  
  const PasskeyRecoveryException(this.message);
  
  @override
  String toString() => 'PasskeyRecoveryException: $message';
}
