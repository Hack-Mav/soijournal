import 'dart:async';
import 'package:flutter/material.dart';
import 'package:soijournal_mobile/core/services/auth_service.dart';
import 'package:soijournal_mobile/core/services/biometric_service.dart';
import 'package:soijournal_mobile/core/services/inactivity_service.dart';
import 'package:soijournal_mobile/core/services/encryption_service.dart';
import 'package:soijournal_mobile/core/services/passkey_service.dart';
import 'package:soijournal_mobile/core/services/database_service.dart';

enum AppInitStatus {
  initializing,
  biometricRequired,
  ready,
  error,
}

class AppInitService {
  static final AppInitService _instance = AppInitService._internal();
  factory AppInitService() => _instance;
  AppInitService._internal();

  AppInitStatus _status = AppInitStatus.initializing;
  String? _errorMessage;
  final StreamController<AppInitStatus> _statusController = StreamController<AppInitStatus>.broadcast();

  AppInitStatus get status => _status;
  String? get errorMessage => _errorMessage;
  Stream<AppInitStatus> get statusStream => _statusController.stream;

  /// Initialize the app and handle authentication requirements
  Future<void> initializeApp() async {
    try {
      _setStatus(AppInitStatus.initializing);
      
      // Initialize core services in order
      await _initializeCoreServices();
      
      // Check if biometric authentication is required
      final biometricRequired = await _checkBiometricRequirement();
      
      if (biometricRequired) {
        _setStatus(AppInitStatus.biometricRequired);
        return;
      }
      
      _setStatus(AppInitStatus.ready);
    } catch (e) {
      _errorMessage = 'Failed to initialize app: $e';
      _setStatus(AppInitStatus.error);
    }
  }

  /// Initialize core app services
  Future<void> _initializeCoreServices() async {
    // Initialize encryption service first
    await EncryptionService.initialize();
    
    // Initialize database
    await DatabaseService.initialize();
    
    // Initialize authentication services
    await AuthService.initialize();
    await PasskeyService.initialize();
    await BiometricService.initialize();
    
    // Initialize inactivity monitoring
    await InactivityService().initialize();
  }

  /// Check if biometric authentication is required on app launch
  Future<bool> _checkBiometricRequirement() async {
    try {
      // Check if biometrics are enabled
      final biometricEnabled = await BiometricService.isBiometricEnabled();
      if (!biometricEnabled) {
        return false;
      }

      // Check if device supports biometrics
      final availability = await BiometricService.initialize();
      if (availability != BiometricAvailability.available) {
        return false;
      }

      // Check if re-authentication is required due to inactivity
      final reauthRequired = await BiometricService.isReAuthenticationRequired();
      return reauthRequired;
    } catch (e) {
      print('Error checking biometric requirement: $e');
      return false;
    }
  }

  /// Perform biometric authentication on app launch
  Future<bool> authenticateOnLaunch() async {
    try {
      final availability = await BiometricService.initialize();
      if (availability != BiometricAvailability.available) {
        _errorMessage = BiometricService.getAvailabilityDescription(availability);
        return false;
      }

      final availableTypes = await BiometricService.getAvailableBiometricTypes();
      final reason = BiometricService.getPromptTitle(availableTypes);

      final authenticated = await BiometricService.authenticate(
        reason: reason,
        useErrorDialogs: true,
        stickyAuth: false, // Don't use sticky for launch prompt
        biometricOnly: false, // Allow passcode as fallback
      );

      if (authenticated) {
        // Start activity monitoring after successful authentication
        InactivityService().startActivityMonitoring();
        _setStatus(AppInitStatus.ready);
      }

      return authenticated;
    } catch (e) {
      _errorMessage = 'Authentication failed: $e';
      return false;
    }
  }

  /// Skip biometric authentication (for development or when biometrics fail)
  void skipBiometricAuth() {
    _setStatus(AppInitStatus.ready);
  }

  /// Retry app initialization
  Future<void> retryInitialization() async {
    _errorMessage = null;
    await initializeApp();
  }

  /// Update app status
  void _setStatus(AppInitStatus status) {
    _status = status;
    _statusController.add(status);
  }

  /// Dispose of resources
  void dispose() {
    _statusController.close();
  }
}

/// App initialization wrapper widget
class AppInitWrapper extends StatefulWidget {
  final Widget child;
  final Widget Function(BuildContext context, VoidCallback authenticate, VoidCallback skip)? biometricPromptBuilder;
  final Widget Function(BuildContext context, String error, VoidCallback retry)? errorBuilder;

  const AppInitWrapper({
    super.key,
    required this.child,
    this.biometricPromptBuilder,
    this.errorBuilder,
  });

  @override
  State<AppInitWrapper> createState() => _AppInitWrapperState();
}

class _AppInitWrapperState extends State<AppInitWrapper> {
  final AppInitService _initService = AppInitService();
  late final StreamSubscription<AppInitStatus> _statusSubscription;

  @override
  void initState() {
    super.initState();
    _statusSubscription = _initService.statusStream.listen((status) {
      if (mounted) {
        setState(() {});
      }
    });
    
    // Start app initialization
    _initService.initializeApp();
  }

  @override
  void dispose() {
    _statusSubscription.cancel();
    _initService.dispose();
    super.dispose();
  }

  Future<void> _authenticate() async {
    final success = await _initService.authenticateOnLaunch();
    if (!success && _initService.errorMessage != null) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(_initService.errorMessage!),
            backgroundColor: Colors.red,
          ),
        );
      }
    }
  }

  void _skipAuth() {
    _initService.skipBiometricAuth();
  }

  void _retryInit() {
    _initService.retryInitialization();
  }

  @override
  Widget build(BuildContext context) {
    switch (_initService.status) {
      case AppInitStatus.initializing:
        return Scaffold(
          body: Center(
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                CircularProgressIndicator(
                  color: Theme.of(context).primaryColor,
                ),
                const SizedBox(height: 16),
                Text(
                  'Initializing SolJournal...',
                  style: Theme.of(context).textTheme.bodyLarge,
                ),
              ],
            ),
          ),
        );

      case AppInitStatus.biometricRequired:
        if (widget.biometricPromptBuilder != null) {
          return widget.biometricPromptBuilder!(context, _authenticate, _skipAuth);
        }

        // Default biometric prompt
        return Scaffold(
          backgroundColor: Colors.black.withValues(alpha: 0.9),
          body: Center(
            child: Card(
              margin: const EdgeInsets.all(32),
              child: Padding(
                padding: const EdgeInsets.all(24),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Icon(
                      Icons.lock,
                      size: 64,
                      color: Theme.of(context).primaryColor,
                    ),
                    const SizedBox(height: 16),
                    Text(
                      'Welcome Back',
                      style: Theme.of(context).textTheme.headlineSmall,
                    ),
                    const SizedBox(height: 8),
                    const Text(
                      'For your security, please authenticate to access your journal.',
                      textAlign: TextAlign.center,
                    ),
                    const SizedBox(height: 24),
                    SizedBox(
                      width: double.infinity,
                      child: ElevatedButton(
                        onPressed: _authenticate,
                        child: const Text('Authenticate'),
                      ),
                    ),
                    const SizedBox(height: 8),
                    TextButton(
                      onPressed: _skipAuth,
                      child: const Text('Skip'),
                    ),
                  ],
                ),
              ),
            ),
          ),
        );

      case AppInitStatus.ready:
        return InactivityWrapper(
          child: widget.child,
        );

      case AppInitStatus.error:
        if (widget.errorBuilder != null) {
          return widget.errorBuilder!(context, _initService.errorMessage ?? 'Unknown error', _retryInit);
        }

        // Default error screen
        return Scaffold(
          body: Center(
            child: Card(
              margin: const EdgeInsets.all(32),
              child: Padding(
                padding: const EdgeInsets.all(24),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Icon(
                      Icons.error,
                      size: 64,
                      color: Colors.red,
                    ),
                    const SizedBox(height: 16),
                    Text(
                      'Initialization Error',
                      style: Theme.of(context).textTheme.headlineSmall,
                    ),
                    const SizedBox(height: 8),
                    Text(
                      _initService.errorMessage ?? 'An unknown error occurred',
                      textAlign: TextAlign.center,
                    ),
                    const SizedBox(height: 24),
                    ElevatedButton(
                      onPressed: _retryInit,
                      child: const Text('Retry'),
                    ),
                  ],
                ),
              ),
            ),
          ),
        );
    }
  }
}

/// Splash screen widget for app initialization
class SplashScreen extends StatelessWidget {
  const SplashScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: Theme.of(context).colorScheme.surface,
      body: Center(
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            // App logo/icon
            Container(
              width: 120,
              height: 120,
              decoration: BoxDecoration(
                color: Theme.of(context).primaryColor,
                borderRadius: BorderRadius.circular(24),
              ),
              child: const Icon(
                Icons.book,
                size: 60,
                color: Colors.white,
              ),
            ),
            const SizedBox(height: 32),
            
            // App name
            Text(
              'SolJournal',
              style: Theme.of(context).textTheme.headlineLarge?.copyWith(
                fontWeight: FontWeight.bold,
                color: Theme.of(context).primaryColor,
              ),
            ),
            const SizedBox(height: 8),
            
            // Tagline
            Text(
              'A Privacy-First Journal',
              style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                color: Theme.of(context).colorScheme.onSurface.withValues(alpha: 0.7),
              ),
            ),
            const SizedBox(height: 48),
            
            // Loading indicator
            CircularProgressIndicator(
              color: Theme.of(context).primaryColor,
            ),
            const SizedBox(height: 16),
            
            Text(
              'Initializing...',
              style: Theme.of(context).textTheme.bodyMedium,
            ),
          ],
        ),
      ),
    );
  }
}
