import 'dart:io';
import 'package:local_auth/local_auth.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

enum AppBiometricType {
  fingerprint,
  face,
  iris,
  none,
}

enum BiometricAvailability {
  available,
  notAvailable,
  notEnrolled,
  lockedOut,
  permanentlyLockedOut,
}

class BiometricService {
  static final LocalAuthentication _auth = LocalAuthentication();
  static const _secureStorage = FlutterSecureStorage();
  
  static const _biometricEnabledKey = 'biometric_enabled';
  static const _lastAuthTimeKey = 'last_auth_time';
  static const _authTimeoutKey = 'auth_timeout';
  static const _inactivityTimeoutKey = 'inactivity_timeout';
  
  // Default timeout values (in minutes)
  static const int _defaultInactivityTimeout = 15; // Require re-auth after inactivity

  /// Initialize biometric service and check availability
  static Future<BiometricAvailability> initialize() async {
    try {
      final isSupported = await _auth.isDeviceSupported();
      
      if (!isSupported) {
        return BiometricAvailability.notAvailable;
      }

      final availableBiometrics = await _auth.getAvailableBiometrics();
      
      if (availableBiometrics.isEmpty) {
        return BiometricAvailability.notEnrolled;
      }

      // Check if biometrics are locked out
      final canCheckBiometrics = await _auth.canCheckBiometrics;
      if (!canCheckBiometrics) {
        return BiometricAvailability.lockedOut;
      }

      return BiometricAvailability.available;
    } catch (e) {
      if (e.toString().contains('permanently')) {
        return BiometricAvailability.permanentlyLockedOut;
      }
      return BiometricAvailability.notAvailable;
    }
  }

  /// Get available biometric types on the device
  static Future<List<AppBiometricType>> getAvailableBiometricTypes() async {
    try {
      final availableBiometrics = await _auth.getAvailableBiometrics();
      final types = <AppBiometricType>[];

      for (final biometric in availableBiometrics) {
        switch (biometric) {
          case BiometricType.fingerprint:
            types.add(AppBiometricType.fingerprint);
            break;
          case BiometricType.face:
            types.add(AppBiometricType.face);
            break;
          case BiometricType.iris:
            types.add(AppBiometricType.iris);
            break;
          case BiometricType.strong:
            types.add(AppBiometricType.fingerprint); // Map strong to fingerprint
            break;
          case BiometricType.weak:
            types.add(AppBiometricType.fingerprint); // Map weak to fingerprint
            break;
        }
      }

      return types;
    } catch (e) {
      return [];
    }
  }

  /// Check if biometrics are enabled for the app
  static Future<bool> isBiometricEnabled() async {
    try {
      final enabled = await _secureStorage.read(key: _biometricEnabledKey);
      return enabled == 'true';
    } catch (e) {
      return false;
    }
  }

  /// Enable biometric authentication
  static Future<bool> enableBiometrics() async {
    try {
      final availability = await initialize();
      if (availability != BiometricAvailability.available) {
        return false;
      }

      // Test biometric authentication
      final authenticated = await authenticate(
        reason: 'Enable biometric authentication',
        useErrorDialogs: false,
        stickyAuth: false,
      );

      if (authenticated) {
        await _secureStorage.write(key: _biometricEnabledKey, value: 'true');
        await _updateLastAuthTime();
        return true;
      }

      return false;
    } catch (e) {
      return false;
    }
  }

  /// Disable biometric authentication
  static Future<void> disableBiometrics() async {
    try {
      await _secureStorage.write(key: _biometricEnabledKey, value: 'false');
      await _secureStorage.delete(key: _lastAuthTimeKey);
    } catch (e) {
      // Handle error silently
    }
  }

  /// Authenticate with biometrics
  static Future<bool> authenticate({
    required String reason,
    bool useErrorDialogs = true,
    bool stickyAuth = true,
    bool biometricOnly = false,
  }) async {
    try {
      final availability = await initialize();
      if (availability != BiometricAvailability.available) {
        return false;
      }

      final authenticated = await _auth.authenticate(
        localizedReason: reason,
        options: AuthenticationOptions(
          useErrorDialogs: useErrorDialogs,
          stickyAuth: stickyAuth,
          biometricOnly: biometricOnly,
        ),
      );

      if (authenticated) {
        await _updateLastAuthTime();
      }

      return authenticated;
    } catch (e) {
      // Handle specific error cases
      if (e.toString().contains('lockedOut')) {
        return false;
      }
      return false;
    }
  }

  /// Check if re-authentication is required due to inactivity
  static Future<bool> isReAuthenticationRequired() async {
    try {
      if (!await isBiometricEnabled()) {
        return false;
      }

      final lastAuthTime = await _secureStorage.read(key: _lastAuthTimeKey);
      if (lastAuthTime == null) {
        return true;
      }

      final lastAuth = DateTime.parse(lastAuthTime);
      final inactivityTimeout = await getInactivityTimeout();
      final now = DateTime.now();

      return now.difference(lastAuth).inMinutes > inactivityTimeout;
    } catch (e) {
      return true; // Require authentication on error
    }
  }

  /// Get the inactivity timeout in minutes
  static Future<int> getInactivityTimeout() async {
    try {
      final timeout = await _secureStorage.read(key: _inactivityTimeoutKey);
      return timeout != null ? int.parse(timeout) : _defaultInactivityTimeout;
    } catch (e) {
      return _defaultInactivityTimeout;
    }
  }

  /// Set the inactivity timeout in minutes
  static Future<void> setInactivityTimeout(int minutes) async {
    try {
      await _secureStorage.write(key: _inactivityTimeoutKey, value: minutes.toString());
    } catch (e) {
      // Handle error silently
    }
  }

  /// Update the last successful authentication time
  static Future<void> _updateLastAuthTime() async {
    try {
      await _secureStorage.write(
        key: _lastAuthTimeKey,
        value: DateTime.now().toIso8601String(),
      );
    } catch (e) {
      // Handle error silently
    }
  }

  /// Get biometric type name for display
  static String getBiometricTypeName(AppBiometricType type) {
    switch (type) {
      case AppBiometricType.fingerprint:
        return 'Fingerprint';
      case AppBiometricType.face:
        return 'Face ID';
      case AppBiometricType.iris:
        return 'Iris Scanner';
      case AppBiometricType.none:
        return 'None';
    }
  }

  /// Get availability description
  static String getAvailabilityDescription(BiometricAvailability availability) {
    switch (availability) {
      case BiometricAvailability.available:
        return 'Biometric authentication is available';
      case BiometricAvailability.notAvailable:
        return 'Biometric authentication is not supported on this device';
      case BiometricAvailability.notEnrolled:
        return 'No biometrics are enrolled on this device';
      case BiometricAvailability.lockedOut:
        return 'Biometric authentication is temporarily locked. Use device PIN to unlock';
      case BiometricAvailability.permanentlyLockedOut:
        return 'Biometric authentication is permanently locked. Use device PIN to unlock';
    }
  }

  /// Check if this is iOS with Face ID
  static bool isFaceIDAvailable(List<AppBiometricType> availableTypes) {
    return Platform.isIOS && availableTypes.contains(AppBiometricType.face);
  }

  /// Check if this is Android with fingerprint
  static bool isFingerprintAvailable(List<AppBiometricType> availableTypes) {
    return Platform.isAndroid && availableTypes.contains(AppBiometricType.fingerprint);
  }

  /// Get platform-specific biometric prompt title
  static String getPromptTitle(List<AppBiometricType> availableTypes) {
    if (isFaceIDAvailable(availableTypes)) {
      return 'Authenticate with Face ID';
    } else if (isFingerprintAvailable(availableTypes)) {
      return 'Authenticate with Fingerprint';
    } else if (availableTypes.contains(AppBiometricType.face)) {
      return 'Authenticate with Face';
    } else if (availableTypes.contains(AppBiometricType.fingerprint)) {
      return 'Authenticate with Fingerprint';
    } else {
      return 'Authenticate with Biometrics';
    }
  }

  /// Get platform-specific biometric hint
  static String getPromptHint(List<AppBiometricType> availableTypes) {
    if (isFaceIDAvailable(availableTypes)) {
      return 'Use Face ID to authenticate';
    } else if (isFingerprintAvailable(availableTypes)) {
      return 'Use your fingerprint to authenticate';
    } else if (availableTypes.contains(AppBiometricType.face)) {
      return 'Use your face to authenticate';
    } else if (availableTypes.contains(AppBiometricType.fingerprint)) {
      return 'Use your fingerprint to authenticate';
    } else {
      return 'Use biometrics to authenticate';
    }
  }

  /// Clear all biometric data (for testing/reset)
  static Future<void> clearAllData() async {
    try {
      await _secureStorage.delete(key: _biometricEnabledKey);
      await _secureStorage.delete(key: _lastAuthTimeKey);
      await _secureStorage.delete(key: _authTimeoutKey);
      await _secureStorage.delete(key: _inactivityTimeoutKey);
    } catch (e) {
      // Handle error silently
    }
  }
}

class BiometricException implements Exception {
  final String message;
  final BiometricAvailability? availability;
  
  const BiometricException(this.message, [this.availability]);
  
  @override
  String toString() => 'BiometricException: $message';
}
