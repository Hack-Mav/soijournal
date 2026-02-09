import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

class PasskeyAuthScreen extends ConsumerStatefulWidget {
  const PasskeyAuthScreen({super.key});

  @override
  ConsumerState<PasskeyAuthScreen> createState() => _PasskeyAuthScreenState();
}

class _PasskeyAuthScreenState extends ConsumerState<PasskeyAuthScreen> {
  bool _isLoading = false;

  Future<void> _authenticateWithPasskey() async {
    setState(() {
      _isLoading = true;
    });

    try {
      // TODO: Implement passkey authentication
      await Future.delayed(const Duration(seconds: 2)); // Simulate authentication
      Navigator.of(context).pushReplacementNamed('/home');
    } catch (e) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Passkey authentication failed: $e')),
      );
    } finally {
      setState(() {
        _isLoading = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Passkey Authentication'),
      ),
      body: Padding(
        padding: const EdgeInsets.all(16.0),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Icon(
              Icons.security,
              size: 80,
              color: Theme.of(context).colorScheme.primary,
            ),
            const SizedBox(height: 24),
            Text(
              'Use your passkey to sign in',
              style: Theme.of(context).textTheme.headlineMedium,
              textAlign: TextAlign.center,
            ),
            const SizedBox(height: 8),
            Text(
              'Authenticate using your device security (Face ID, Touch ID, or Windows Hello)',
              style: Theme.of(context).textTheme.bodyMedium,
              textAlign: TextAlign.center,
            ),
            const SizedBox(height: 32),
            ElevatedButton.icon(
              onPressed: _isLoading ? null : _authenticateWithPasskey,
              icon: _isLoading
                  ? const SizedBox(
                      width: 20,
                      height: 20,
                      child: CircularProgressIndicator(strokeWidth: 2),
                    )
                  : const Icon(Icons.security),
              label: Text(_isLoading ? 'Authenticating...' : 'Use Passkey'),
              style: ElevatedButton.styleFrom(
                padding: const EdgeInsets.symmetric(vertical: 16),
              ),
            ),
            const SizedBox(height: 16),
            TextButton(
              onPressed: () {
                Navigator.of(context).pushReplacementNamed('/auth');
              },
              child: const Text('Use Password Instead'),
            ),
          ],
        ),
      ),
    );
  }
}
