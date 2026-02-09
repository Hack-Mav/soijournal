import 'dart:convert';
import 'dart:math';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:uuid/uuid.dart';

class PasskeyService {
  static final _secureStorage = const FlutterSecureStorage();
  static const _uuid = Uuid();

  /// Initialize the passkey service
  static Future<void> initialize() async {
    try {
      // For now, we'll simulate passkey support
      // In a real implementation, you would check WebAuthn support
      print('Passkey service initialized');
    } catch (e) {
      throw PasskeyException('Failed to initialize passkey service: $e');
    }
  }

  /// Register a new passkey for the user
  static Future<PasskeyCredential> registerPasskey({
    required String username,
    required String displayName,
    String? userId,
  }) async {
    try {
      // Generate or use provided user ID
      final actualUserId = userId ?? _uuid.v4();
      
      // Simulate passkey registration
      // In a real implementation, you would use WebAuthn API
      final credentialId = _generateCredentialId();
      
      // Store the passkey metadata securely
      await _storePasskeyMetadata(
        credentialId: credentialId,
        username: username,
        displayName: displayName,
        userId: actualUserId,
        publicKey: _generateMockPublicKey(),
      );

      return PasskeyCredential(
        id: credentialId,
        username: username,
        displayName: displayName,
        userId: actualUserId,
        createdAt: DateTime.now(),
      );
    } catch (e) {
      throw PasskeyException('Failed to register passkey: $e');
    }
  }

  /// Authenticate with an existing passkey
  static Future<PasskeyAuthenticationResult> authenticateWithPasskey({
    String? username,
  }) async {
    try {
      // Get stored passkey IDs for this user (or all if username is null)
      final storedPasskeys = await _getStoredPasskeyIds(username: username);
      
      if (storedPasskeys.isEmpty) {
        throw PasskeyException('No passkeys found for authentication');
      }

      // Simulate authentication
      // In a real implementation, you would use WebAuthn API
      final credentialId = storedPasskeys.first;
      
      // Get the associated user info
      final passkeyInfo = await _getPasskeyInfo(credentialId);
      
      return PasskeyAuthenticationResult(
        credentialId: credentialId,
        username: passkeyInfo['username'] as String,
        displayName: passkeyInfo['displayName'] as String,
        userId: passkeyInfo['userId'] as String,
        authenticatedAt: DateTime.now(),
      );
    } catch (e) {
      throw PasskeyException('Passkey authentication failed: $e');
    }
  }

  /// Get all registered passkeys for a user
  static Future<List<PasskeyCredential>> getRegisteredPasskeys({String? username}) async {
    try {
      final passkeys = <PasskeyCredential>[];
      final storedKeys = await _secureStorage.readAll();
      
      for (final entry in storedKeys.entries) {
        if (entry.key.startsWith('passkey_')) {
          try {
            final data = jsonDecode(entry.value);
            if (username == null || data['username'] == username) {
              passkeys.add(PasskeyCredential(
                id: data['credentialId'],
                username: data['username'],
                displayName: data['displayName'],
                userId: data['userId'],
                createdAt: DateTime.parse(data['createdAt']),
              ));
            }
          } catch (e) {
            // Skip invalid entries
            continue;
          }
        }
      }
      
      return passkeys;
    } catch (e) {
      throw PasskeyException('Failed to get registered passkeys: $e');
    }
  }

  /// Delete a specific passkey
  static Future<bool> deletePasskey(String credentialId) async {
    try {
      await _secureStorage.delete(key: 'passkey_$credentialId');
      return true;
    } catch (e) {
      throw PasskeyException('Failed to delete passkey: $e');
    }
  }

  /// Delete all passkeys for a user
  static Future<bool> deleteAllPasskeys({String? username}) async {
    try {
      final storedKeys = await _secureStorage.readAll();
      final keysToDelete = <String>[];
      
      for (final entry in storedKeys.entries) {
        if (entry.key.startsWith('passkey_')) {
          try {
            final data = jsonDecode(entry.value);
            if (username == null || data['username'] == username) {
              keysToDelete.add(entry.key);
            }
          } catch (e) {
            // Skip invalid entries
            continue;
          }
        }
      }
      
      for (final key in keysToDelete) {
        await _secureStorage.delete(key: key);
      }
      
      return true;
    } catch (e) {
      throw PasskeyException('Failed to delete passkeys: $e');
    }
  }

  /// Check if any passkeys are registered
  static Future<bool> hasRegisteredPasskeys({String? username}) async {
    try {
      final passkeys = await getRegisteredPasskeys(username: username);
      return passkeys.isNotEmpty;
    } catch (e) {
      return false;
    }
  }

  /// Generate a random challenge for WebAuthn operations
  
  static String _generateCredentialId() {
    return _uuid.v4();
  }

  static String _generateMockPublicKey() {
    // Generate a mock public key for demonstration
    final random = Random.secure();
    final bytes = List<int>.generate(64, (i) => random.nextInt(256));
    return base64.encode(bytes);
  }

  /// Store passkey metadata securely
  static Future<void> _storePasskeyMetadata({
    required String credentialId,
    required String username,
    required String displayName,
    required String userId,
    required String publicKey,
  }) async {
    final metadata = {
      'credentialId': credentialId,
      'username': username,
      'displayName': displayName,
      'userId': userId,
      'publicKey': publicKey,
      'createdAt': DateTime.now().toIso8601String(),
    };
    
    await _secureStorage.write(
      key: 'passkey_$credentialId',
      value: jsonEncode(metadata),
    );
  }

  /// Get stored passkey IDs for authentication
  static Future<List<String>> _getStoredPasskeyIds({String? username}) async {
    final passkeyIds = <String>[];
    final storedKeys = await _secureStorage.readAll();
    
    for (final entry in storedKeys.entries) {
      if (entry.key.startsWith('passkey_')) {
        try {
          final data = jsonDecode(entry.value);
          if (username == null || data['username'] == username) {
            passkeyIds.add(data['credentialId']);
          }
        } catch (e) {
          // Skip invalid entries
          continue;
        }
      }
    }
    
    return passkeyIds;
  }

  /// Get passkey info by credential ID
  static Future<Map<String, dynamic>> _getPasskeyInfo(String credentialId) async {
    final stored = await _secureStorage.read(key: 'passkey_$credentialId');
    if (stored == null) {
      throw PasskeyException('Passkey not found: $credentialId');
    }
    
    return jsonDecode(stored);
  }
}

class PasskeyCredential {
  final String id;
  final String username;
  final String displayName;
  final String userId;
  final DateTime createdAt;

  PasskeyCredential({
    required this.id,
    required this.username,
    required this.displayName,
    required this.userId,
    required this.createdAt,
  });

  Map<String, dynamic> toJson() {
    return {
      'id': id,
      'username': username,
      'displayName': displayName,
      'userId': userId,
      'createdAt': createdAt.toIso8601String(),
    };
  }

  factory PasskeyCredential.fromJson(Map<String, dynamic> json) {
    return PasskeyCredential(
      id: json['id'],
      username: json['username'],
      displayName: json['displayName'],
      userId: json['userId'],
      createdAt: DateTime.parse(json['createdAt']),
    );
  }
}

class PasskeyAuthenticationResult {
  final String credentialId;
  final String username;
  final String displayName;
  final String userId;
  final DateTime authenticatedAt;

  PasskeyAuthenticationResult({
    required this.credentialId,
    required this.username,
    required this.displayName,
    required this.userId,
    required this.authenticatedAt,
  });
}

class PasskeyException implements Exception {
  final String message;
  
  const PasskeyException(this.message);
  
  @override
  String toString() => 'PasskeyException: $message';
}
