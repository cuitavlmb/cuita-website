import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../../state/staff_state.dart';
import '../../theme/app_theme.dart';
import '../../widgets/common.dart';
import '../portal_kit.dart';

class _PasswordBox extends StatefulWidget {
  final TextEditingController controller;
  final String hint;
  const _PasswordBox({required this.controller, required this.hint});
  @override
  State<_PasswordBox> createState() => _PasswordBoxState();
}

class _PasswordBoxState extends State<_PasswordBox> {
  bool _show = false;
  @override
  Widget build(BuildContext context) => TextField(
        controller: widget.controller,
        obscureText: !_show,
        autocorrect: false,
        enableSuggestions: false,
        maxLength: 100,
        decoration: InputDecoration(hintText: widget.hint, counterText: '', suffixIcon: IconButton(icon: Icon(_show ? LucideIcons.eyeOff : LucideIcons.eye, size: 18), onPressed: () => setState(() => _show = !_show))),
      );
}

/// Change Username / Password for one's own login, with the website's rules: the super admin, and the content manager
/// (basePath '/api/content/account', role content). The login is refreshed, so you stay signed in.
class SuperAdminAccount extends StatefulWidget {
  final String basePath;
  final StaffRole role;
  final String label;
  const SuperAdminAccount({super.key, this.basePath = '/api/super-admin/account', this.role = StaffRole.superAdmin, this.label = 'super admin'});
  @override
  State<SuperAdminAccount> createState() => _SuperAdminAccountState();
}

class _SuperAdminAccountState extends State<SuperAdminAccount> {
  int _tab = 0;
  bool _busy = false;
  ({bool ok, String text})? _msg;
  String _loginName = '';
  final _newUser = TextEditingController(), _unPass = TextEditingController(), _curPass = TextEditingController(), _newPass = TextEditingController();

  @override
  void initState() {
    super.initState();
    () async {
      try {
        final d = await apiOf(context).get(widget.basePath) as Map;
        if (mounted && '${d['username'] ?? ''}'.isNotEmpty) setState(() => _loginName = '${d['username']}');
      } catch (_) {}
    }();
  }

  @override
  void dispose() {
    for (final c in [_newUser, _unPass, _curPass, _newPass]) {
      c.dispose();
    }
    super.dispose();
  }

  void _fail(String t) => setState(() => _msg = (ok: false, text: t));

  Future<void> _username() async {
    setState(() => _msg = null);
    final name = _newUser.text.trim();
    final me = context.read<StaffState>().name;
    if (name.isEmpty) return _fail('Enter the new username.');
    if (name.length > 20) return _fail('The username can have at most 20 characters.');
    if (name.length < 3) return _fail('The username needs at least 3 characters.');
    if (!RegExp(r'^[\p{L}\p{M}\p{N}._-]+$', unicode: true).hasMatch(name)) return _fail('Use only letters, numbers, dot, underscore or hyphen (no spaces).');
    if (_unPass.text.isEmpty) return _fail('Enter your current password.');
    if (name.toLowerCase() == (_loginName.isEmpty ? me : _loginName).toLowerCase()) return _fail('The new username must be different from the current one.');
    if (!await confirmDialog(context, 'Change the ${widget.label} username to "$name"? You will keep working with the new name.', yes: 'Change')) return;
    setState(() => _busy = true);
    try {
      final staff = context.read<StaffState>();
      final pass = _unPass.text;
      final r = await staff.api.post('${widget.basePath}/username', {'newUsername': name, 'currentPassword': pass}) as Map;
      final now = '${r['username'] ?? name}';
      await staff.login(widget.role, now, pass); // fresh login: the old one ended on the server
      if (mounted) {
        _newUser.clear();
        _unPass.clear();
        setState(() {
          _loginName = now;
          _msg = (ok: true, text: 'Username changed. You are now "$now" everywhere in the app.');
        });
      }
    } catch (e) {
      if (mounted) _fail(friendly(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _password() async {
    setState(() => _msg = null);
    if (_curPass.text.isEmpty) return _fail('Enter your current password.');
    if (_newPass.text.isEmpty) return _fail('Enter the new password.');
    if (_newPass.text.length < 8) return _fail('The new password needs at least 8 characters.');
    if (_newPass.text == _curPass.text) return _fail('The new password must be different from the current one.');
    if (!await confirmDialog(context, 'Change the ${widget.label} password?', yes: 'Change')) return;
    setState(() => _busy = true);
    try {
      final staff = context.read<StaffState>();
      final me = _loginName.isEmpty ? staff.name : _loginName;
      final next = _newPass.text;
      await staff.api.post('${widget.basePath}/password', {'currentPassword': _curPass.text, 'newPassword': next});
      await staff.login(widget.role, me, next);
      if (mounted) {
        _curPass.clear();
        _newPass.clear();
        setState(() => _msg = (ok: true, text: 'Password changed. Use the new password the next time you log in.'));
      }
    } catch (e) {
      if (mounted) _fail(friendly(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final me = context.read<StaffState>().name;
    return pageList([
      const Text('Change Username / Password', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 18)),
      const Text('These are your own login details. Your current password is needed for both.', style: TextStyle(color: AppColors.gray500, fontSize: 12.5)),
      const SizedBox(height: 10),
      SegmentTabs(labels: const ['Change Username', 'Change Password'], index: _tab, onChanged: (i) => setState(() {
            _tab = i;
            _msg = null;
          })),
      if (_msg != null) infoBanner(_msg!.text, bg: _msg!.ok ? AppColors.emerald50 : AppColors.rose50, fg: _msg!.ok ? AppColors.emerald700 : AppColors.rose700),
      const SizedBox(height: 8),
      AppCard(
        child: _tab == 0
            ? Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                Text.rich(TextSpan(text: 'Current username: ', style: const TextStyle(color: AppColors.gray500), children: [TextSpan(text: _loginName.isEmpty ? me : _loginName, style: const TextStyle(fontWeight: FontWeight.w800, color: AppColors.gray800))])),
                const FieldLabel('Enter New Username'),
                TextField(
                  controller: _newUser,
                  autocorrect: false,
                  maxLength: 20,
                  onChanged: (_) => setState(() {}),
                  inputFormatters: [FilteringTextInputFormatter.allow(RegExp(r'[\p{L}\p{M}\p{N}._-]', unicode: true)), LengthLimitingTextInputFormatter(20)],
                  decoration: InputDecoration(hintText: 'New username (max 20 characters)', counterText: '${_newUser.text.length}/20'),
                ),
                const FieldLabel('Enter Current Password'),
                _PasswordBox(controller: _unPass, hint: 'Current password'),
                const SizedBox(height: 14),
                ElevatedButton(onPressed: _busy ? null : _username, child: Text(_busy ? 'Saving…' : 'Submit')),
              ])
            : Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                const FieldLabel('Enter Current Password'),
                _PasswordBox(controller: _curPass, hint: 'Current password'),
                const FieldLabel('Enter New Password'),
                _PasswordBox(controller: _newPass, hint: 'New password (at least 8 characters)'),
                const SizedBox(height: 14),
                ElevatedButton(onPressed: _busy ? null : _password, child: Text(_busy ? 'Saving…' : 'Submit')),
              ]),
      ),
    ]);
  }
}
