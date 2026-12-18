import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../api/api_client.dart';
import '../config.dart';
import '../state/app_state.dart';
import '../theme/app_theme.dart';
import '../widgets/common.dart';

/// Same look as the web /parent-login page.
class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key});
  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final _phone = TextEditingController();
  final _password = TextEditingController();
  bool _show = false;
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _phone.dispose();
    _password.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    FocusScope.of(context).unfocus();
    if (_phone.text.trim().isEmpty || _password.text.isEmpty) {
      setState(() => _error = 'Phone number and password required');
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await context.read<AppState>().login(_phone.text, _password.text);
      if (!mounted) return;
      // Root widget now shows the child picker or dashboard.
      Navigator.of(context).popUntil((r) => r.isFirst);
    } on ApiException catch (e) {
      setState(() => _error = e.message);
    } catch (_) {
      setState(() => _error = 'Login failed. Please try again.');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final school = context.watch<AppState>().school;
    final name = (school?.schoolName.isNotEmpty ?? false) ? school!.schoolName : AppConfig.fallbackSchoolName;
    return Scaffold(
      body: Container(
        decoration: const BoxDecoration(gradient: AppGradients.login),
        child: SafeArea(
          child: Center(
            child: SingleChildScrollView(
              padding: const EdgeInsets.all(20),
              child: Column(children: [
                SchoolLogo(logo: school?.logo, size: 88),
                const SizedBox(height: 14),
                const Text('Parent Portal',
                    style: TextStyle(color: Colors.white, fontSize: 26, fontWeight: FontWeight.w900)),
                const SizedBox(height: 4),
                Text(name, textAlign: TextAlign.center, style: const TextStyle(color: AppColors.teal300, fontSize: 13)),
                const SizedBox(height: 24),
                Container(
                  padding: const EdgeInsets.all(24),
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(24),
                    boxShadow: const [BoxShadow(color: Colors.black38, blurRadius: 30, offset: Offset(0, 12))],
                  ),
                  child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                    const Text('Welcome Back!',
                        textAlign: TextAlign.center,
                        style: TextStyle(fontSize: 22, fontWeight: FontWeight.w900, color: AppColors.gray800)),
                    const SizedBox(height: 4),
                    const Text('Sign in to view your child\'s details',
                        textAlign: TextAlign.center, style: TextStyle(color: AppColors.gray500, fontSize: 13)),
                    const SizedBox(height: 22),
                    const Text('Phone Number',
                        style: TextStyle(fontWeight: FontWeight.w600, color: AppColors.gray700, fontSize: 14)),
                    const SizedBox(height: 8),
                    TextField(
                      controller: _phone,
                      keyboardType: TextInputType.phone,
                      textInputAction: TextInputAction.next,
                      inputFormatters: [FilteringTextInputFormatter.digitsOnly],
                      decoration: const InputDecoration(
                        hintText: 'Enter registered phone number',
                        prefixIcon: Icon(LucideIcons.phone, size: 18, color: AppColors.gray400),
                      ),
                    ),
                    const SizedBox(height: 16),
                    const Text('Password',
                        style: TextStyle(fontWeight: FontWeight.w600, color: AppColors.gray700, fontSize: 14)),
                    const SizedBox(height: 8),
                    TextField(
                      controller: _password,
                      obscureText: !_show,
                      textInputAction: TextInputAction.done,
                      onSubmitted: (_) => _submit(),
                      decoration: InputDecoration(
                        hintText: 'Enter password',
                        prefixIcon: const Icon(LucideIcons.lock, size: 18, color: AppColors.gray400),
                        suffixIcon: IconButton(
                          icon: Icon(_show ? LucideIcons.eyeOff : LucideIcons.eye, size: 18, color: AppColors.gray400),
                          onPressed: () => setState(() => _show = !_show),
                        ),
                      ),
                    ),
                    const SizedBox(height: 14),
                    Container(
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(
                        color: AppColors.teal50,
                        border: Border.all(color: AppColors.teal100),
                        borderRadius: BorderRadius.circular(12),
                      ),
                      child: const Row(children: [
                        Icon(LucideIcons.info, size: 16, color: AppColors.teal700),
                        SizedBox(width: 8),
                        Expanded(
                          child: Text('Username: your registered phone number',
                              style: TextStyle(color: AppColors.teal700, fontSize: 12)),
                        ),
                      ]),
                    ),
                    if (_error != null) ...[
                      const SizedBox(height: 14),
                      Container(
                        padding: const EdgeInsets.all(12),
                        decoration: BoxDecoration(
                          color: AppColors.rose50,
                          border: Border.all(color: AppColors.rose100),
                          borderRadius: BorderRadius.circular(12),
                        ),
                        child: Text(_error!, style: const TextStyle(color: AppColors.rose700, fontSize: 13)),
                      ),
                    ],
                    const SizedBox(height: 20),
                    ElevatedButton(
                      onPressed: _busy ? null : _submit,
                      child: _busy
                          ? const SizedBox(
                              width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2.5, color: Colors.white))
                          : const Text('Sign In'),
                    ),
                  ]),
                ),
                const SizedBox(height: 18),
                TextButton.icon(
                  onPressed: () => Navigator.of(context).maybePop(),
                  icon: const Icon(LucideIcons.arrowLeft, size: 16),
                  label: const Text('Back to Home'),
                  style: TextButton.styleFrom(foregroundColor: Colors.white70),
                ),
              ]),
            ),
          ),
        ),
      ),
    );
  }
}
