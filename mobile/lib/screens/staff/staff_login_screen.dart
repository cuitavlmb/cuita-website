import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../../api/api_client.dart' show ApiException;
import '../../config.dart';
import '../../state/app_state.dart';
import '../../state/staff_state.dart';
import '../../theme/app_theme.dart';
import '../../widgets/common.dart';

/// Login page for Teacher, Admin, Super Admin and Content Manager (same look as the parent login).
class StaffLoginScreen extends StatefulWidget {
  final StaffRole role;
  const StaffLoginScreen({super.key, required this.role});
  @override
  State<StaffLoginScreen> createState() => _StaffLoginScreenState();
}

class _StaffLoginScreenState extends State<StaffLoginScreen> {
  final _user = TextEditingController();
  final _password = TextEditingController();
  bool _show = false;
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _user.dispose();
    _password.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    FocusScope.of(context).unfocus();
    if (_user.text.trim().isEmpty || _password.text.isEmpty) {
      setState(() => _error = 'Username and password required');
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await context.read<StaffState>().login(widget.role, _user.text, _password.text);
      if (!mounted) return;
      Navigator.of(context).popUntil((r) => r.isFirst); // the root now shows this role's dashboard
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
    final role = widget.role;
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
                Text('${role.title} Portal',
                    style: const TextStyle(color: Colors.white, fontSize: 26, fontWeight: FontWeight.w900)),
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
                    Text(role.subtitle,
                        textAlign: TextAlign.center, style: const TextStyle(color: AppColors.gray500, fontSize: 13)),
                    const SizedBox(height: 22),
                    Text(role.usernameHint,
                        style: const TextStyle(fontWeight: FontWeight.w600, color: AppColors.gray700, fontSize: 14)),
                    const SizedBox(height: 8),
                    TextField(
                      controller: _user,
                      textInputAction: TextInputAction.next,
                      autocorrect: false,
                      decoration: InputDecoration(
                        hintText: 'Enter ${role.usernameHint.toLowerCase()}',
                        prefixIcon: Icon(role.icon, size: 18, color: AppColors.gray400),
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
