import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:soijournal_mobile/core/services/auth_service.dart';
import 'package:soijournal_mobile/presentation/screens/auth/auth_screen.dart';
import 'package:soijournal_mobile/presentation/screens/home/home_screen.dart';

class AuthWrapper extends ConsumerStatefulWidget {
  const AuthWrapper({super.key});

  @override
  ConsumerState<AuthWrapper> createState() => _AuthWrapperState();
}

class _AuthWrapperState extends ConsumerState<AuthWrapper> {
  bool _isLoading = true;
  bool _isAuthenticated = false;

  @override
  void initState() {
    super.initState();
    _checkAuthenticationStatus();
  }

  Future<void> _checkAuthenticationStatus() async {
    try {
      await AuthService.hasSetupAuthentication();
      final isAuthenticated = await AuthService.isAuthenticationValid();
      
      setState(() {
        _isLoading = false;
        _isAuthenticated = isAuthenticated;
      });
    } catch (e) {
      setState(() {
        _isLoading = false;
        _isAuthenticated = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_isLoading) {
      return const Scaffold(
        body: Center(
          child: CircularProgressIndicator(),
        ),
      );
    }

    if (_isAuthenticated) {
      return const HomeScreen();
    }

    return const AuthScreen();
  }
}
