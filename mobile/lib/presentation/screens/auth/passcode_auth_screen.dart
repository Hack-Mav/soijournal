import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

class PasscodeAuthScreen extends ConsumerStatefulWidget {
  const PasscodeAuthScreen({super.key});

  @override
  ConsumerState<PasscodeAuthScreen> createState() => _PasscodeAuthScreenState();
}

class _PasscodeAuthScreenState extends ConsumerState<PasscodeAuthScreen> {
  final List<String> _passcode = [];
  bool _isLoading = false;

  void _addDigit(String digit) {
    if (_passcode.length < 6) {
      setState(() {
        _passcode.add(digit);
      });
      
      if (_passcode.length == 6) {
        _verifyPasscode();
      }
    }
  }

  void _removeDigit() {
    if (_passcode.isNotEmpty) {
      setState(() {
        _passcode.removeLast();
      });
    }
  }

  Future<void> _verifyPasscode() async {
    setState(() {
      _isLoading = true;
    });

    try {
      // TODO: Implement passcode verification
      await Future.delayed(const Duration(seconds: 1)); // Simulate verification
      Navigator.of(context).pushReplacementNamed('/home');
    } catch (e) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Invalid passcode: $e')),
      );
      setState(() {
        _passcode.clear();
      });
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
        title: const Text('Enter Passcode'),
      ),
      body: Padding(
        padding: const EdgeInsets.all(16.0),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Text(
              'Enter your 6-digit passcode',
              style: Theme.of(context).textTheme.headlineMedium,
              textAlign: TextAlign.center,
            ),
            const SizedBox(height: 32),
            Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: List.generate(6, (index) {
                return Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 8),
                  child: Container(
                    width: 20,
                    height: 20,
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      color: index < _passcode.length
                          ? Theme.of(context).colorScheme.primary
                          : Theme.of(context).colorScheme.outline,
                    ),
                  ),
                );
              }),
            ),
            const SizedBox(height: 48),
            Expanded(
              child: GridView.count(
                crossAxisCount: 3,
                childAspectRatio: 1.5,
                mainAxisSpacing: 16,
                crossAxisSpacing: 16,
                children: [
                  ...List.generate(9, (index) {
                    final digit = (index + 1).toString();
                    return ElevatedButton(
                      onPressed: _isLoading ? null : () => _addDigit(digit),
                      child: Text(
                        digit,
                        style: Theme.of(context).textTheme.headlineMedium,
                      ),
                    );
                  }),
                  ElevatedButton(
                    onPressed: _isLoading ? null : () => _addDigit('0'),
                    child: Text(
                      '0',
                      style: Theme.of(context).textTheme.headlineMedium,
                    ),
                  ),
                  ElevatedButton.icon(
                    onPressed: _isLoading ? null : _removeDigit,
                    icon: const Icon(Icons.backspace),
                    label: const Text('Clear'),
                  ),
                ],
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
