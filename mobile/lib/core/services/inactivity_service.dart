import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:soijournal_mobile/core/services/biometric_service.dart';
import 'package:soijournal_mobile/core/services/auth_service.dart';

class InactivityService {
  static final InactivityService _instance = InactivityService._internal();
  factory InactivityService() => _instance;
  InactivityService._internal();

  Timer? _inactivityTimer;
  Timer? _checkTimer;
  int _currentTimeout = 15; // Default 15 minutes
  DateTime? _lastActivity;
  final StreamController<void> _inactivityStreamController = StreamController<void>.broadcast();
  final StreamController<void> _reauthRequiredStreamController = StreamController<void>.broadcast();

  Stream<void> get inactivityStream => _inactivityStreamController.stream;
  Stream<void> get reauthRequiredStream => _reauthRequiredStreamController.stream;

  /// Initialize the inactivity monitoring service
  Future<void> initialize() async {
    try {
      _currentTimeout = await BiometricService.getInactivityTimeout();
      _lastActivity = DateTime.now();
      
      // Start periodic check (every 30 seconds)
      _startPeriodicCheck();
      
      // Listen for user activity
      _setupActivityListeners();
      
      print('Inactivity service initialized with timeout: $_currentTimeout minutes');
    } catch (e) {
      print('Error initializing inactivity service: $e');
    }
  }

  /// Start monitoring for user inactivity
  void startActivityMonitoring() {
    _lastActivity = DateTime.now();
    _startInactivityTimer();
  }

  /// Stop monitoring for user inactivity
  void stopActivityMonitoring() {
    _inactivityTimer?.cancel();
    _checkTimer?.cancel();
  }

  /// Update the last activity timestamp
  void updateLastActivity() {
    _lastActivity = DateTime.now();
    _restartInactivityTimer();
  }

  /// Set a custom timeout (in minutes)
  Future<void> setTimeout(int minutes) async {
    if (minutes < 1 || minutes > 120) {
      throw ArgumentError('Timeout must be between 1 and 120 minutes');
    }

    _currentTimeout = minutes;
    await BiometricService.setInactivityTimeout(minutes);
    _restartInactivityTimer();
    
    print('Inactivity timeout updated to $minutes minutes');
  }

  /// Get current timeout in minutes
  int get currentTimeout => _currentTimeout;

  /// Get time until next authentication is required
  Duration get timeUntilReauth {
    if (_lastActivity == null) return Duration.zero;
    
    final elapsed = DateTime.now().difference(_lastActivity!);
    final timeoutDuration = Duration(minutes: _currentTimeout);
    
    final remaining = timeoutDuration - elapsed;
    return remaining.isNegative ? Duration.zero : remaining;
  }

  /// Check if re-authentication is required
  bool get isReauthRequired {
    return timeUntilReauth == Duration.zero;
  }

  /// Force re-authentication immediately
  void forceReauth() {
    _reauthRequiredStreamController.add(null);
  }

  /// Start the inactivity timer
  void _startInactivityTimer() {
    _inactivityTimer?.cancel();
    _inactivityTimer = Timer(Duration(minutes: _currentTimeout), () {
      _onInactivityTimeout();
    });
  }

  /// Restart the inactivity timer
  void _restartInactivityTimer() {
    _startInactivityTimer();
  }

  /// Start periodic check for re-authentication requirements
  void _startPeriodicCheck() {
    _checkTimer?.cancel();
    _checkTimer = Timer.periodic(const Duration(seconds: 30), (_) {
      _checkReauthRequirement();
    });
  }

  /// Handle inactivity timeout
  void _onInactivityTimeout() {
    print('Inactivity timeout reached');
    _inactivityStreamController.add(null);
    
    // Check if biometric authentication is enabled
    _checkBiometricReauth();
  }

  /// Check if re-authentication is required based on biometric settings
  Future<void> _checkBiometricReauth() async {
    try {
      final biometricEnabled = await BiometricService.isBiometricEnabled();
      if (biometricEnabled) {
        final reauthRequired = await BiometricService.isReAuthenticationRequired();
        if (reauthRequired) {
          _reauthRequiredStreamController.add(null);
        }
      }
    } catch (e) {
      print('Error checking biometric re-auth: $e');
    }
  }

  /// Periodic check for re-authentication requirements
  Future<void> _checkReauthRequirement() async {
    try {
      final biometricEnabled = await BiometricService.isBiometricEnabled();
      if (biometricEnabled) {
        final reauthRequired = await BiometricService.isReAuthenticationRequired();
        if (reauthRequired && !isReauthRequired) {
          _reauthRequiredStreamController.add(null);
        }
      }
    } catch (e) {
      print('Error in periodic re-auth check: $e');
    }
  }

  /// Setup activity listeners
  void _setupActivityListeners() {
    // Listen for touch events using gesture detection
    WidgetsBinding.instance.addPostFrameCallback((_) {
      // For Flutter apps, we'll use a simpler approach with keyboard events
      // Touch events will be handled by the InactivityWrapper widget
    });

    // Listen for keyboard events
    HardwareKeyboard.instance.addHandler(_handleKeyEvent);
  }

  /// Handle keyboard events
  bool _handleKeyEvent(KeyEvent event) {
    if (event is KeyDownEvent) {
      updateLastActivity();
    }
    return false; // Don't consume the event
  }

  /// Dispose of timers and streams
  void dispose() {
    _inactivityTimer?.cancel();
    _checkTimer?.cancel();
    _inactivityStreamController.close();
    _reauthRequiredStreamController.close();
    HardwareKeyboard.instance.removeHandler(_handleKeyEvent);
  }
}

/// Inactivity widget that wraps the app and handles re-authentication prompts
class InactivityWrapper extends StatefulWidget {
  final Widget child;
  final Widget Function(BuildContext context, VoidCallback authenticate)? reauthPromptBuilder;

  const InactivityWrapper({
    super.key,
    required this.child,
    this.reauthPromptBuilder,
  });

  @override
  State<InactivityWrapper> createState() => _InactivityWrapperState();
}

class _InactivityWrapperState extends State<InactivityWrapper> {
  final InactivityService _inactivityService = InactivityService();
  bool _showReauthPrompt = false;

  @override
  void initState() {
    super.initState();
    _inactivityService.initialize();
    _inactivityService.startActivityMonitoring();
    
    // Listen for re-authentication requirements
    _inactivityService.reauthRequiredStream.listen((_) {
      if (mounted) {
        _showReauthDialog();
      }
    });
  }

  @override
  void dispose() {
    _inactivityService.dispose();
    super.dispose();
  }

  Future<void> _showReauthDialog() async {
    setState(() {
      _showReauthPrompt = true;
    });
  }

  Future<void> _authenticate() async {
    try {
      final success = await AuthService.authenticateWithBiometrics(
        customReason: 'Re-authenticate to continue using SolJournal',
      );
      
      if (success) {
        setState(() {
          _showReauthPrompt = false;
        });
        _inactivityService.updateLastActivity();
      } else {
        // Handle authentication failure
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(
              content: Text('Authentication failed. Please try again.'),
              backgroundColor: Colors.red,
            ),
          );
        }
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text('Authentication error: $e'),
            backgroundColor: Colors.red,
          ),
        );
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_showReauthPrompt) {
      if (widget.reauthPromptBuilder != null) {
        return widget.reauthPromptBuilder!(context, _authenticate);
      }
      
      // Default re-authentication prompt
      return Scaffold(
        backgroundColor: Colors.black.withValues(alpha: 0.8),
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
                    'Re-authentication Required',
                    style: Theme.of(context).textTheme.headlineSmall,
                  ),
                  const SizedBox(height: 8),
                  const Text(
                    'For your security, please authenticate to continue using SolJournal.',
                    textAlign: TextAlign.center,
                  ),
                  const SizedBox(height: 24),
                  ElevatedButton(
                    onPressed: _authenticate,
                    child: const Text('Authenticate'),
                  ),
                ],
              ),
            ),
          ),
        ),
      );
    }

    return widget.child;
  }
}

/// Mixin for easily adding inactivity monitoring to pages
mixin InactivityMixin<T extends StatefulWidget> on State<T> {
  final InactivityService _inactivityService = InactivityService();

  @override
  void initState() {
    super.initState();
    _inactivityService.updateLastActivity();
  }

  /// Update activity when user interacts with the page
  void updateActivity() {
    _inactivityService.updateLastActivity();
  }

  /// Get time until re-authentication is required
  Duration get timeUntilReauth => _inactivityService.timeUntilReauth;

  /// Check if re-authentication is required
  bool get isReauthRequired => _inactivityService.isReauthRequired;
}
