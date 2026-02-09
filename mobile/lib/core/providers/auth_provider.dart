import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:soijournal_mobile/core/services/auth_service.dart';

// Authentication state provider
final authStateProvider = StateNotifierProvider<AuthNotifier, AsyncValue<AuthState>>((ref) {
  return AuthNotifier();
});

class AuthNotifier extends StateNotifier<AsyncValue<AuthState>> {
  AuthNotifier() : super(const AsyncValue.loading()) {
    _checkAuthStatus();
  }

  Future<void> _checkAuthStatus() async {
    state = const AsyncValue.loading();
    try {
      // Check if user is authenticated by checking last auth time
      final isAuthenticated = await AuthService.isAuthenticationValid();
      // Default to password auth method for now
      final authMethod = isAuthenticated ? AuthMethod.password : AuthMethod.none;
      
      state = AsyncValue.data(AuthState(
        isAuthenticated: isAuthenticated,
        authMethod: authMethod,
        isLoading: false,
      ));
    } catch (error, stackTrace) {
      state = AsyncValue.error(error, stackTrace);
    }
  }

  Future<void> authenticateWithPassword(String password) async {
    state = const AsyncValue.loading();
    try {
      final success = await AuthService.authenticateWithPasscode(password);
      if (success) {
        state = AsyncValue.data(const AuthState(
          isAuthenticated: true,
          authMethod: AuthMethod.password,
          isLoading: false,
        ));
      } else {
        state = AsyncValue.data(const AuthState(
          isAuthenticated: false,
          authMethod: AuthMethod.none,
          isLoading: false,
          error: 'Invalid password',
        ));
      }
    } catch (error, stackTrace) {
      state = AsyncValue.error(error, stackTrace);
    }
  }

  Future<void> authenticateWithBiometrics() async {
    state = const AsyncValue.loading();
    try {
      final success = await AuthService.authenticateWithBiometrics();
      if (success) {
        state = AsyncValue.data(const AuthState(
          isAuthenticated: true,
          authMethod: AuthMethod.biometric,
          isLoading: false,
        ));
      } else {
        state = AsyncValue.data(const AuthState(
          isAuthenticated: false,
          authMethod: AuthMethod.none,
          isLoading: false,
          error: 'Biometric authentication failed',
        ));
      }
    } catch (error, stackTrace) {
      state = AsyncValue.error(error, stackTrace);
    }
  }

  Future<void> authenticateWithPasskey() async {
    state = const AsyncValue.loading();
    try {
      final success = await AuthService.authenticateWithPasskey();
      if (success) {
        state = AsyncValue.data(const AuthState(
          isAuthenticated: true,
          authMethod: AuthMethod.passkey,
          isLoading: false,
        ));
      } else {
        state = AsyncValue.data(const AuthState(
          isAuthenticated: false,
          authMethod: AuthMethod.none,
          isLoading: false,
          error: 'Passkey authentication failed',
        ));
      }
    } catch (error, stackTrace) {
      state = AsyncValue.error(error, stackTrace);
    }
  }

  Future<void> setupAuth(String password, {bool enableBiometrics = false}) async {
    state = const AsyncValue.loading();
    try {
      // Use passcode setup for now
      final success = await AuthService.authenticateWithPasscode(password);
      if (success) {
        await _checkAuthStatus();
      } else {
        state = AsyncValue.data(const AuthState(
          isAuthenticated: false,
          authMethod: AuthMethod.none,
          isLoading: false,
          error: 'Setup failed',
        ));
      }
    } catch (error, stackTrace) {
      state = AsyncValue.error(error, stackTrace);
    }
  }

  Future<void> signOut() async {
    try {
      await AuthService.logout();
      state = AsyncValue.data(const AuthState(
        isAuthenticated: false,
        authMethod: AuthMethod.none,
        isLoading: false,
      ));
    } catch (error, stackTrace) {
      state = AsyncValue.error(error, stackTrace);
    }
  }

  Future<void> refresh() async {
    await _checkAuthStatus();
  }
}

// Authentication settings provider
final authSettingsProvider = StateNotifierProvider<AuthSettingsNotifier, AsyncValue<AuthSettings>>((ref) {
  return AuthSettingsNotifier();
});

class AuthSettingsNotifier extends StateNotifier<AsyncValue<AuthSettings>> {
  AuthSettingsNotifier() : super(const AsyncValue.loading()) {
    _loadSettings();
  }

  Future<void> _loadSettings() async {
    state = const AsyncValue.loading();
    try {
      // Create default settings for now since AuthService doesn't have getAuthSettings
      final settings = const AuthSettings(
        passwordEnabled: true,
        biometricsEnabled: false,
        passkeyEnabled: false,
        autoLockEnabled: true,
        autoLockTimeout: Duration(minutes: 5),
        requireAuthOnStartup: true,
      );
      state = AsyncValue.data(settings);
    } catch (error, stackTrace) {
      state = AsyncValue.error(error, stackTrace);
    }
  }

  Future<void> updateSettings(AuthSettings settings) async {
    try {
      // For now, just update the state since AuthService doesn't have updateAuthSettings
      state = AsyncValue.data(settings);
    } catch (error, stackTrace) {
      state = AsyncValue.error(error, stackTrace);
    }
  }
}

class AuthState {
  final bool isAuthenticated;
  final AuthMethod authMethod;
  final bool isLoading;
  final String? error;

  const AuthState({
    required this.isAuthenticated,
    required this.authMethod,
    required this.isLoading,
    this.error,
  });

  AuthState copyWith({
    bool? isAuthenticated,
    AuthMethod? authMethod,
    bool? isLoading,
    String? error,
  }) {
    return AuthState(
      isAuthenticated: isAuthenticated ?? this.isAuthenticated,
      authMethod: authMethod ?? this.authMethod,
      isLoading: isLoading ?? this.isLoading,
      error: error,
    );
  }
}

enum AuthMethod {
  none,
  password,
  biometric,
  passkey,
}

class AuthSettings {
  final bool passwordEnabled;
  final bool biometricsEnabled;
  final bool passkeyEnabled;
  final bool autoLockEnabled;
  final Duration autoLockTimeout;
  final bool requireAuthOnStartup;

  const AuthSettings({
    required this.passwordEnabled,
    required this.biometricsEnabled,
    required this.passkeyEnabled,
    required this.autoLockEnabled,
    required this.autoLockTimeout,
    required this.requireAuthOnStartup,
  });

  AuthSettings copyWith({
    bool? passwordEnabled,
    bool? biometricsEnabled,
    bool? passkeyEnabled,
    bool? autoLockEnabled,
    Duration? autoLockTimeout,
    bool? requireAuthOnStartup,
  }) {
    return AuthSettings(
      passwordEnabled: passwordEnabled ?? this.passwordEnabled,
      biometricsEnabled: biometricsEnabled ?? this.biometricsEnabled,
      passkeyEnabled: passkeyEnabled ?? this.passkeyEnabled,
      autoLockEnabled: autoLockEnabled ?? this.autoLockEnabled,
      autoLockTimeout: autoLockTimeout ?? this.autoLockTimeout,
      requireAuthOnStartup: requireAuthOnStartup ?? this.requireAuthOnStartup,
    );
  }
}
