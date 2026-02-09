import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:soijournal_mobile/core/services/auth_service.dart';
import 'package:soijournal_mobile/core/services/passkey_service.dart';
import 'package:soijournal_mobile/presentation/widgets/common_button.dart';
import 'package:soijournal_mobile/presentation/widgets/common_text_field.dart';

class PasskeySetupPage extends ConsumerStatefulWidget {
  const PasskeySetupPage({super.key});

  @override
  ConsumerState<PasskeySetupPage> createState() => _PasskeySetupPageState();
}

class _PasskeySetupPageState extends ConsumerState<PasskeySetupPage> {
  final _formKey = GlobalKey<FormState>();
  final _usernameController = TextEditingController();
  final _displayNameController = TextEditingController();
  bool _isLoading = false;
  bool _isRegistering = false;
  List<PasskeyCredential> _registeredPasskeys = [];

  @override
  void initState() {
    super.initState();
    _loadRegisteredPasskeys();
  }

  @override
  void dispose() {
    _usernameController.dispose();
    _displayNameController.dispose();
    super.dispose();
  }

  Future<void> _loadRegisteredPasskeys() async {
    setState(() {
      _isLoading = true;
    });

    try {
      final passkeys = await AuthService.getRegisteredPasskeys();
      setState(() {
        _registeredPasskeys = passkeys;
        _isLoading = false;
      });
    } catch (e) {
      setState(() {
        _isLoading = false;
      });
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Error loading passkeys: $e')),
        );
      }
    }
  }

  Future<void> _registerPasskey() async {
    if (!_formKey.currentState!.validate()) {
      return;
    }

    setState(() {
      _isRegistering = true;
    });

    try {
      final credential = await AuthService.registerPasskey(
        username: _usernameController.text.trim(),
        displayName: _displayNameController.text.trim(),
      );

      setState(() {
        _isRegistering = false;
        _registeredPasskeys.add(credential);
      });

      // Clear form
      _usernameController.clear();
      _displayNameController.clear();

      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Passkey registered successfully!')),
        );
      }
    } catch (e) {
      setState(() {
        _isRegistering = false;
      });

      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Failed to register passkey: $e')),
        );
      }
    }
  }

  Future<void> _deletePasskey(PasskeyCredential passkey) async {
    try {
      await AuthService.deletePasskey(passkey.id);
      setState(() {
        _registeredPasskeys.removeWhere((p) => p.id == passkey.id);
      });

      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Passkey deleted successfully!')),
        );
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Failed to delete passkey: $e')),
        );
      }
    }
  }

  Future<void> _authenticateWithPasskey() async {
    try {
      final success = await AuthService.authenticateWithPasskey();
      
      if (mounted) {
        if (success) {
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(content: Text('Authentication successful!')),
          );
          Navigator.of(context).pop(true);
        } else {
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(content: Text('Authentication failed')),
          );
        }
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Authentication error: $e')),
        );
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Passkey Setup'),
        backgroundColor: Theme.of(context).colorScheme.inversePrimary,
      ),
      body: Padding(
        padding: const EdgeInsets.all(16.0),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            // Registration Form
            Card(
              child: Padding(
                padding: const EdgeInsets.all(16.0),
                child: Form(
                  key: _formKey,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'Register New Passkey',
                        style: Theme.of(context).textTheme.titleLarge,
                      ),
                      const SizedBox(height: 16),
                      CommonTextField(
                        controller: _usernameController,
                        labelText: 'Username',
                        hintText: 'Enter your username',
                        validator: (value) {
                          if (value == null || value.trim().isEmpty) {
                            return 'Please enter a username';
                          }
                          return null;
                        },
                      ),
                      const SizedBox(height: 12),
                      CommonTextField(
                        controller: _displayNameController,
                        labelText: 'Display Name',
                        hintText: 'Enter your display name',
                        validator: (value) {
                          if (value == null || value.trim().isEmpty) {
                            return 'Please enter a display name';
                          }
                          return null;
                        },
                      ),
                      const SizedBox(height: 16),
                      CommonButton(
                        onPressed: _isRegistering ? null : _registerPasskey,
                        child: _isRegistering
                            ? const CircularProgressIndicator()
                            : const Text('Register Passkey'),
                      ),
                    ],
                  ),
                ),
              ),
            ),
            const SizedBox(height: 24),

            // Registered Passkeys
            Expanded(
              child: Card(
                child: Padding(
                  padding: const EdgeInsets.all(16.0),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          Text(
                            'Registered Passkeys',
                            style: Theme.of(context).textTheme.titleLarge,
                          ),
                          if (_registeredPasskeys.isNotEmpty)
                            TextButton(
                              onPressed: _authenticateWithPasskey,
                              child: const Text('Test Authentication'),
                            ),
                        ],
                      ),
                      const SizedBox(height: 16),
                      if (_isLoading)
                        const Center(child: CircularProgressIndicator())
                      else if (_registeredPasskeys.isEmpty)
                        const Center(
                          child: Text(
                            'No passkeys registered yet.\nCreate your first passkey above.',
                            textAlign: TextAlign.center,
                            style: TextStyle(color: Colors.grey),
                          ),
                        )
                      else
                        Expanded(
                          child: ListView.builder(
                            itemCount: _registeredPasskeys.length,
                            itemBuilder: (context, index) {
                              final passkey = _registeredPasskeys[index];
                              return PasskeyTile(
                                passkey: passkey,
                                onDelete: () => _deletePasskey(passkey),
                              );
                            },
                          ),
                        ),
                    ],
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class PasskeyTile extends StatelessWidget {
  final PasskeyCredential passkey;
  final VoidCallback onDelete;

  const PasskeyTile({
    super.key,
    required this.passkey,
    required this.onDelete,
  });

  @override
  Widget build(BuildContext context) {
    return Card(
      margin: const EdgeInsets.only(bottom: 8.0),
      child: ListTile(
        leading: const Icon(Icons.fingerprint),
        title: Text(passkey.displayName),
        subtitle: Text(
          'Username: ${passkey.username}\nCreated: ${_formatDate(passkey.createdAt)}',
        ),
        trailing: IconButton(
          icon: const Icon(Icons.delete, color: Colors.red),
          onPressed: () {
            showDialog(
              context: context,
              builder: (context) => AlertDialog(
                title: const Text('Delete Passkey'),
                content: Text(
                  'Are you sure you want to delete the passkey for "${passkey.displayName}"?',
                ),
                actions: [
                  TextButton(
                    onPressed: () => Navigator.of(context).pop(),
                    child: const Text('Cancel'),
                  ),
                  TextButton(
                    onPressed: () {
                      Navigator.of(context).pop();
                      onDelete();
                    },
                    style: TextButton.styleFrom(foregroundColor: Colors.red),
                    child: const Text('Delete'),
                  ),
                ],
              ),
            );
          },
        ),
      ),
    );
  }

  String _formatDate(DateTime date) {
    return '${date.day}/${date.month}/${date.year}';
  }
}
