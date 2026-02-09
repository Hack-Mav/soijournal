import 'package:flutter/services.dart';
import 'package:local_auth/local_auth.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:soijournal_mobile/core/services/encryption_service.dart';
import 'package:soijournal_mobile/core/services/passkey_service.dart';
import 'package:soijournal_mobile/core/services/biometric_service.dart';

class AuthService {
  static final LocalAuthentication _localAuth = LocalAuthentication();
  static final _secureStorage = const FlutterSecureStorage();
  static bool _isAuthenticated = false;
  static DateTime? _lastAuthenticationTime;
  static const Duration _authTimeout = Duration(minutes: 5);

  static Future<void> initialize() async {
    // Initialize biometric service
    await BiometricService.initialize();
    
    // Initialize passkey service
    await PasskeyService.initialize();
    
    // Check if re-authentication is needed
    if (await BiometricService.isReAuthenticationRequired()) {
      _isAuthenticated = false;
    } else {
      _isAuthenticated = true;
    }
  }

  /// Enhanced biometric authentication with platform-specific prompts
  static Future<bool> authenticateWithBiometrics({String? customReason}) async {
    try {
      final availability = await BiometricService.initialize();
      if (availability != BiometricAvailability.available) {
        throw AuthException(BiometricService.getAvailabilityDescription(availability));
      }

      final availableTypes = await BiometricService.getAvailableBiometricTypes();
      final reason = customReason ?? BiometricService.getPromptTitle(availableTypes);

      final authenticated = await BiometricService.authenticate(
        reason: reason,
        useErrorDialogs: true,
        stickyAuth: true,
        biometricOnly: false, // Allow passcode as fallback
      );

      if (authenticated) {
        _isAuthenticated = true;
        _lastAuthenticationTime = DateTime.now();
        return true;
      }
      return false;
    } on PlatformException catch (e) {
      throw AuthException('Biometric authentication failed: ${e.message}');
    } catch (e) {
      throw AuthException('Authentication failed: $e');
    }
  }

  /// Biometric authentication for sensitive operations
  static Future<bool> authenticateForSensitiveOperation(String operation) async {
    final reason = 'Authenticate to $operation';
    return await authenticateWithBiometrics(customReason: reason);
  }

  /// Check if user is currently authenticated
  static bool get isAuthenticated => _isAuthenticated;

  /// Get last authentication time
  static DateTime? get lastAuthenticationTime => _lastAuthenticationTime;

  /// Check if re-authentication is required
  static Future<bool> isReAuthenticationRequired() async {
    if (!_isAuthenticated) return true;
    return await BiometricService.isReAuthenticationRequired();
  }

  /// Force re-authentication
  static Future<void> forceReAuthentication() async {
    _isAuthenticated = false;
    _lastAuthenticationTime = null;
  }

  static Future<bool> authenticateWithPasskey({String? username}) async {
    try {
      final result = await PasskeyService.authenticateWithPasskey(username: username);
      
      // Store authentication session
      await _secureStorage.write(
        key: 'current_user',
        value: result.userId,
      );
      
      _isAuthenticated = true;
      _lastAuthenticationTime = DateTime.now();
      return true;
    } catch (e) {
      throw AuthException('Passkey authentication failed: $e');
    }
  }

  static Future<bool> authenticateWithPasscode(String passcode) async {
    try {
      final storedHash = await _secureStorage.read(key: 'passcode_hash');
      
      if (storedHash == null) {
        // First time setup - create passcode
        final hash = await EncryptionService.hashPassword(passcode);
        await _secureStorage.write(key: 'passcode_hash', value: hash);
        
        _isAuthenticated = true;
        _lastAuthenticationTime = DateTime.now();
        return true;
      } else {
        // Verify existing passcode
        final isValid = await EncryptionService.verifyPassword(passcode, storedHash);
        if (isValid) {
          _isAuthenticated = true;
          _lastAuthenticationTime = DateTime.now();
          return true;
        }
        return false;
      }
    } catch (e) {
      throw AuthException('Passcode authentication failed: $e');
    }
  }

  /// Check if user is currently authenticated with timeout consideration
  static Future<bool> isAuthenticationValid() async {
    if (!_isAuthenticated || _lastAuthenticationTime == null) {
      return false;
    }
    
    // Check if authentication has expired
    if (DateTime.now().difference(_lastAuthenticationTime!) > _authTimeout) {
      _isAuthenticated = false;
      _lastAuthenticationTime = null;
      return false;
    }
    
    return true;
  }

  static Future<void> lock() async {
    _isAuthenticated = false;
    _lastAuthenticationTime = null;
  }

  static Future<void> logout() async {
    await lock();
    // Optionally clear sensitive data from memory
  }

  static Future<bool> hasSetupAuthentication() async {
    final passcodeHash = await _secureStorage.read(key: 'passcode_hash');
    return passcodeHash != null;
  }

  static Future<AuthMethod> getPreferredAuthMethod() async {
    final passcodeHash = await _secureStorage.read(key: 'passcode_hash');
    
    if (passcodeHash != null) {
      return AuthMethod.passcode;
    } else {
      return AuthMethod.none;
    }
  }

  static Future<void> setPreferredAuthMethod(AuthMethod method) async {
    switch (method) {
      case AuthMethod.passkey:
        // Passkey functionality disabled
        break;
      case AuthMethod.passcode:
        // Will be created on first setup
        break;
      case AuthMethod.biometric:
        // Biometric authentication uses system settings
        break;
      case AuthMethod.none:
        await _secureStorage.delete(key: 'passcode_hash');
        break;
    }
  }

  static Future<bool> isBiometricAvailable() async {
    return await _localAuth.canCheckBiometrics && 
           await _localAuth.isDeviceSupported();
  }

  static Future<bool> isPasskeyAvailable() async {
    try {
      return await PasskeyService.hasRegisteredPasskeys();
    } catch (e) {
      return false;
    }
  }

  static Future<PasskeyCredential> registerPasskey({
    required String username,
    required String displayName,
    String? userId,
  }) async {
    try {
      return await PasskeyService.registerPasskey(
        username: username,
        displayName: displayName,
        userId: userId,
      );
    } catch (e) {
      throw AuthException('Failed to register passkey: $e');
    }
  }

  static Future<List<PasskeyCredential>> getRegisteredPasskeys({String? username}) async {
    try {
      return await PasskeyService.getRegisteredPasskeys(username: username);
    } catch (e) {
      throw AuthException('Failed to get registered passkeys: $e');
    }
  }

  static Future<bool> deletePasskey(String credentialId) async {
    try {
      return await PasskeyService.deletePasskey(credentialId);
    } catch (e) {
      throw AuthException('Failed to delete passkey: $e');
    }
  }

  static Future<bool> deleteAllPasskeys({String? username}) async {
    try {
      return await PasskeyService.deleteAllPasskeys(username: username);
    } catch (e) {
      throw AuthException('Failed to delete passkeys: $e');
    }
  }
}

enum AuthMethod {
  none,
  passkey,
  passcode,
  biometric,
}

class AuthException implements Exception {
  final String message;
  
  const AuthException(this.message);
  
  @override
  String toString() => 'AuthException: $message';
}
