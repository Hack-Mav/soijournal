import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:soijournal_mobile/core/services/auth_service.dart';
import 'package:soijournal_mobile/presentation/screens/auth/setup_auth_screen.dart';
import 'package:soijournal_mobile/presentation/screens/auth/passcode_auth_screen.dart';
import 'package:soijournal_mobile/presentation/widgets/common/loading_widget.dart';

class AuthScreen extends ConsumerStatefulWidget {
  const AuthScreen({super.key});

  @override
  ConsumerState<AuthScreen> createState() => _AuthScreenState();
}

class _AuthScreenState extends ConsumerState<AuthScreen> {
  bool _isLoading = false;
  AuthMethod? _preferredMethod;

  @override
  void initState() {
    super.initState();
    _checkAuthSetup();
  }

  Future<void> _checkAuthSetup() async {
    setState(() => _isLoading = true);
    
    try {
      final hasSetup = await AuthService.hasSetupAuthentication();
      final method = await AuthService.getPreferredAuthMethod();
      
      setState(() {
        _isLoading = false;
        _preferredMethod = hasSetup ? method : null;
      });
    } catch (e) {
      setState(() => _isLoading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_isLoading) {
      return const Scaffold(
        body: LoadingWidget(),
      );
    }

    if (_preferredMethod == null) {
      return const SetupAuthScreen();
    }

    return Scaffold(
      body: Container(
        decoration: BoxDecoration(
          gradient: LinearGradient(
            begin: Alignment.topCenter,
            end: Alignment.bottomCenter,
            colors: [
              Theme.of(context).colorScheme.primary.withValues(alpha: 0.1),
              Theme.of(context).colorScheme.surface,
            ],
          ),
        ),
        child: SafeArea(
          child: Padding(
            padding: const EdgeInsets.all(24.0),
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                // Logo and Title
                Column(
                  children: [
                    Icon(
                      Icons.book_rounded,
                      size: 80,
                      color: Theme.of(context).colorScheme.primary,
                    ),
                    const SizedBox(height: 16),
                    Text(
                      'SolJournal',
                      style: Theme.of(context).textTheme.headlineLarge?.copyWith(
                        fontWeight: FontWeight.bold,
                        color: Theme.of(context).colorScheme.primary,
                      ),
                    ),
                    const SizedBox(height: 8),
                    Text(
                      'Your private journal, secured',
                      style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                        color: Theme.of(context).colorScheme.onSurface.withValues(alpha: 0.7),
                      ),
                    ),
                  ],
                ),
                
                const SizedBox(height: 48),
                
                // Authentication Options
                Column(
                  children: [
                    if (_preferredMethod == AuthMethod.biometric) ...[
                      _buildAuthOption(
                        icon: Icons.fingerprint,
                        title: 'Biometric Authentication',
                        subtitle: 'Use your fingerprint or face',
                        onTap: () => _authenticateWithBiometrics(),
                      ),
                      const SizedBox(height: 12),
                    ],
                    
                    if (_preferredMethod == AuthMethod.passkey) ...[
                      _buildAuthOption(
                        icon: Icons.key,
                        title: 'Passkey Authentication',
                        subtitle: 'Use your secure passkey',
                        onTap: () => _authenticateWithPasskey(),
                      ),
                      const SizedBox(height: 12),
                    ],
                    
                    if (_preferredMethod == AuthMethod.passcode) ...[
                      _buildAuthOption(
                        icon: Icons.lock,
                        title: 'Passcode Authentication',
                        subtitle: 'Enter your passcode',
                        onTap: () => _authenticateWithPasscode(),
                      ),
                      const SizedBox(height: 12),
                    ],
                    
                    // Alternative options
                    _buildAuthOption(
                      icon: Icons.more_horiz,
                      title: 'Other Options',
                      subtitle: 'Try a different authentication method',
                      onTap: () => _showAlternativeOptions(),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  Widget _buildAuthOption({
    required IconData icon,
    required String title,
    required String subtitle,
    required VoidCallback onTap,
  }) {
    return Card(
      child: ListTile(
        leading: CircleAvatar(
          backgroundColor: Theme.of(context).colorScheme.primary.withValues(alpha: 0.1),
          child: Icon(
            icon,
            color: Theme.of(context).colorScheme.primary,
          ),
        ),
        title: Text(title),
        subtitle: Text(subtitle),
        trailing: const Icon(Icons.arrow_forward_ios),
        onTap: onTap,
      ),
    );
  }

  Future<void> _authenticateWithBiometrics() async {
    try {
      final success = await AuthService.authenticateWithBiometrics();
      if (success) {
        // Navigation will be handled by AuthWrapper
      } else {
        _showError('Biometric authentication failed');
      }
    } catch (e) {
      _showError('Authentication error: $e');
    }
  }

  Future<void> _authenticateWithPasskey() async {
    try {
      final success = await AuthService.authenticateWithPasskey();
      if (success) {
        // Navigation will be handled by AuthWrapper
      } else {
        _showError('Passkey authentication failed');
      }
    } catch (e) {
      _showError('Authentication error: $e');
    }
  }

  Future<void> _authenticateWithPasscode() async {
    Navigator.of(context).push(
      MaterialPageRoute(
        builder: (context) => const PasscodeAuthScreen(),
      ),
    );
  }

  void _showAlternativeOptions() {
    showModalBottomSheet(
      context: context,
      builder: (context) => Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          ListTile(
            leading: const Icon(Icons.fingerprint),
            title: const Text('Biometric'),
            onTap: () {
              Navigator.pop(context);
              _authenticateWithBiometrics();
            },
          ),
          ListTile(
            leading: const Icon(Icons.key),
            title: const Text('Passkey'),
            onTap: () {
              Navigator.pop(context);
              _authenticateWithPasskey();
            },
          ),
          ListTile(
            leading: const Icon(Icons.lock),
            title: const Text('Passcode'),
            onTap: () {
              Navigator.pop(context);
              _authenticateWithPasscode();
            },
          ),
          const Divider(),
          ListTile(
            leading: const Icon(Icons.settings),
            title: const Text('Change Authentication Method'),
            onTap: () {
              Navigator.pop(context);
              Navigator.of(context).push(
                MaterialPageRoute(
                  builder: (context) => const SetupAuthScreen(),
                ),
              );
            },
          ),
        ],
      ),
    );
  }

  void _showError(String message) {
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(message),
        backgroundColor: Theme.of(context).colorScheme.error,
      ),
    );
  }
}
