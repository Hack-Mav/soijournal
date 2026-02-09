import 'package:flutter/material.dart';
import 'package:soijournal_mobile/core/services/biometric_service.dart';
import 'package:soijournal_mobile/core/services/auth_service.dart';
import 'package:soijournal_mobile/presentation/widgets/common_button.dart';
import 'package:soijournal_mobile/presentation/widgets/common_text_field.dart';

class BiometricSetupPage extends StatefulWidget {
  const BiometricSetupPage({super.key});

  @override
  State<BiometricSetupPage> createState() => _BiometricSetupPageState();
}

class _BiometricSetupPageState extends State<BiometricSetupPage> {
  BiometricAvailability? _availability;
  List<AppBiometricType> _availableTypes = [];
  bool _isLoading = true;
  bool _biometricEnabled = false;
  int _inactivityTimeout = 15;
  final TextEditingController _timeoutController = TextEditingController();

  @override
  void initState() {
    super.initState();
    _loadBiometricStatus();
  }

  @override
  void dispose() {
    _timeoutController.dispose();
    super.dispose();
  }

  Future<void> _loadBiometricStatus() async {
    setState(() => _isLoading = true);
    
    try {
      final availability = await BiometricService.initialize();
      final availableTypes = await BiometricService.getAvailableBiometricTypes();
      final enabled = await BiometricService.isBiometricEnabled();
      final timeout = await BiometricService.getInactivityTimeout();

      setState(() {
        _availability = availability;
        _availableTypes = availableTypes;
        _biometricEnabled = enabled;
        _inactivityTimeout = timeout;
        _timeoutController.text = timeout.toString();
        _isLoading = false;
      });
    } catch (e) {
      setState(() => _isLoading = false);
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Error loading biometric status: $e')),
        );
      }
    }
  }

  Future<void> _enableBiometrics() async {
    setState(() => _isLoading = true);

    try {
      final success = await BiometricService.enableBiometrics();
      
      if (success) {
        setState(() => _biometricEnabled = true);
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(content: Text('Biometric authentication enabled!')),
          );
        }
      } else {
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(content: Text('Failed to enable biometric authentication')),
          );
        }
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Error enabling biometrics: $e')),
        );
      }
    } finally {
      setState(() => _isLoading = false);
    }
  }

  Future<void> _disableBiometrics() async {
    try {
      await BiometricService.disableBiometrics();
      setState(() => _biometricEnabled = false);
      
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Biometric authentication disabled')),
        );
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Error disabling biometrics: $e')),
        );
      }
    }
  }

  Future<void> _testBiometrics() async {
    try {
      final success = await AuthService.authenticateWithBiometrics(
        customReason: 'Test biometric authentication',
      );
      
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(success ? 'Authentication successful!' : 'Authentication failed'),
            backgroundColor: success ? Colors.green : Colors.red,
          ),
        );
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Test failed: $e')),
        );
      }
    }
  }

  Future<void> _updateInactivityTimeout() async {
    final timeout = int.tryParse(_timeoutController.text);
    if (timeout == null || timeout < 1 || timeout > 120) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Please enter a timeout between 1 and 120 minutes')),
        );
      }
      return;
    }

    try {
      await BiometricService.setInactivityTimeout(timeout);
      setState(() => _inactivityTimeout = timeout);
      
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Inactivity timeout updated to $timeout minutes')),
        );
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Error updating timeout: $e')),
        );
      }
    }
  }

  Widget _buildBiometricIcon() {
    if (_availableTypes.isEmpty) return const Icon(Icons.fingerprint_outlined);
    
    if (BiometricService.isFaceIDAvailable(_availableTypes)) {
      return const Icon(Icons.face, size: 64);
    } else if (BiometricService.isFingerprintAvailable(_availableTypes)) {
      return const Icon(Icons.fingerprint, size: 64);
    } else if (_availableTypes.contains(AppBiometricType.face)) {
      return const Icon(Icons.face, size: 64);
    } else {
      return const Icon(Icons.fingerprint, size: 64);
    }
  }

  Widget _buildAvailabilityStatus() {
    if (_availability == null) {
      return const CircularProgressIndicator();
    }

    String status;
    Color color;
    IconData icon;

    switch (_availability!) {
      case BiometricAvailability.available:
        status = 'Available';
        color = Colors.green;
        icon = Icons.check_circle;
        break;
      case BiometricAvailability.notAvailable:
        status = 'Not Available';
        color = Colors.red;
        icon = Icons.error;
        break;
      case BiometricAvailability.notEnrolled:
        status = 'Not Enrolled';
        color = Colors.orange;
        icon = Icons.warning;
        break;
      case BiometricAvailability.lockedOut:
        status = 'Temporarily Locked';
        color = Colors.orange;
        icon = Icons.lock;
        break;
      case BiometricAvailability.permanentlyLockedOut:
        status = 'Permanently Locked';
        color = Colors.red;
        icon = Icons.lock;
        break;
    }

    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Icon(icon, color: color, size: 20),
        const SizedBox(width: 8),
        Text(status, style: TextStyle(color: color, fontWeight: FontWeight.bold)),
      ],
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Biometric Authentication'),
        backgroundColor: Theme.of(context).colorScheme.inversePrimary,
      ),
      body: _isLoading
          ? const Center(child: CircularProgressIndicator())
          : SingleChildScrollView(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  // Biometric Status Card
                  Card(
                    child: Padding(
                      padding: const EdgeInsets.all(16),
                      child: Column(
                        children: [
                          _buildBiometricIcon(),
                          const SizedBox(height: 16),
                          Text(
                            'Biometric Status',
                            style: Theme.of(context).textTheme.headlineSmall,
                          ),
                          const SizedBox(height: 8),
                          _buildAvailabilityStatus(),
                          const SizedBox(height: 8),
                          Text(
                            BiometricService.getAvailabilityDescription(_availability!),
                            textAlign: TextAlign.center,
                            style: Theme.of(context).textTheme.bodyMedium,
                          ),
                        ],
                      ),
                    ),
                  ),
                  const SizedBox(height: 16),

                  // Available Biometrics
                  if (_availableTypes.isNotEmpty) ...[
                    Card(
                      child: Padding(
                        padding: const EdgeInsets.all(16),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              'Available Biometrics',
                              style: Theme.of(context).textTheme.titleLarge,
                            ),
                            const SizedBox(height: 8),
                            ..._availableTypes.map((type) => Padding(
                              padding: const EdgeInsets.symmetric(vertical: 4),
                              child: Row(
                                children: [
                                  Icon(_getBiometricIcon(type)),
                                  const SizedBox(width: 8),
                                  Text(BiometricService.getBiometricTypeName(type)),
                                ],
                              ),
                            )),
                          ],
                        ),
                      ),
                    ),
                    const SizedBox(height: 16),
                  ],

                  // Enable/Disable Biometrics
                  if (_availability == BiometricAvailability.available) ...[
                    Card(
                      child: Padding(
                        padding: const EdgeInsets.all(16),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              'Biometric Authentication',
                              style: Theme.of(context).textTheme.titleLarge,
                            ),
                            const SizedBox(height: 8),
                            SwitchListTile(
                              title: const Text('Enable biometric authentication'),
                              subtitle: const Text('Use your fingerprint or face to authenticate'),
                              value: _biometricEnabled,
                              onChanged: (value) {
                                if (value) {
                                  _enableBiometrics();
                                } else {
                                  _disableBiometrics();
                                }
                              },
                            ),
                            if (_biometricEnabled) ...[
                              const SizedBox(height: 16),
                              CommonButton(
                                onPressed: _testBiometrics,
                                child: const Text('Test Authentication'),
                              ),
                            ],
                          ],
                        ),
                      ),
                    ),
                    const SizedBox(height: 16),
                  ],

                  // Inactivity Timeout Settings
                  if (_biometricEnabled) ...[
                    Card(
                      child: Padding(
                        padding: const EdgeInsets.all(16),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              'Security Settings',
                              style: Theme.of(context).textTheme.titleLarge,
                            ),
                            const SizedBox(height: 16),
                            CommonTextField(
                              controller: _timeoutController,
                              labelText: 'Inactivity Timeout (minutes)',
                              hintText: 'Enter timeout between 1-120 minutes',
                              keyboardType: TextInputType.number,
                            ),
                            const SizedBox(height: 16),
                            CommonButton(
                              onPressed: _updateInactivityTimeout,
                              child: const Text('Update Timeout'),
                            ),
                            const SizedBox(height: 8),
                            Text(
                              'You will be required to authenticate again after $_inactivityTimeout minutes of inactivity.',
                              style: Theme.of(context).textTheme.bodySmall,
                            ),
                          ],
                        ),
                      ),
                    ),
                    const SizedBox(height: 16),
                  ],

                  // Platform-specific information
                  Card(
                    child: Padding(
                      padding: const EdgeInsets.all(16),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            'Platform Information',
                            style: Theme.of(context).textTheme.titleLarge,
                          ),
                          const SizedBox(height: 8),
                          if (BiometricService.isFaceIDAvailable(_availableTypes)) ...[
                            const Text('• Face ID is available on this device'),
                            const Text('• You can use Face ID for quick authentication'),
                            const Text('• Face ID requires iOS 11+ and compatible device'),
                          ] else if (BiometricService.isFingerprintAvailable(_availableTypes)) ...[
                            const Text('• Fingerprint authentication is available'),
                            const Text('• You can use your fingerprint for quick authentication'),
                            const Text('• Make sure your fingerprints are enrolled in device settings'),
                          ] else if (_availableTypes.isNotEmpty) ...[
                            const Text('• Biometric authentication is available'),
                            const Text('• You can use available biometrics for quick authentication'),
                          ] else ...[
                            const Text('• No biometrics are available on this device'),
                            const Text('• You can enable biometrics in device settings if supported'),
                            const Text('• Passkey authentication is still available'),
                          ],
                        ],
                      ),
                    ),
                  ),
                ],
              ),
            ),
    );
  }

  IconData _getBiometricIcon(AppBiometricType type) {
    switch (type) {
      case AppBiometricType.fingerprint:
        return Icons.fingerprint;
      case AppBiometricType.face:
        return Icons.face;
      case AppBiometricType.iris:
        return Icons.visibility;
      case AppBiometricType.none:
        return Icons.block;
    }
  }
}
