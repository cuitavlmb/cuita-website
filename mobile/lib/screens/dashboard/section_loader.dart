import 'dart:async';

import 'package:flutter/material.dart';

import '../../theme/app_theme.dart';
import '../../widgets/common.dart';

/// Loads data for a dashboard section with pull-to-refresh, loading and error
/// states — the mobile stand-in for the web's batch load + 60s auto refresh.
class SectionLoader<T> extends StatefulWidget {
  final Future<T> Function() load;
  final String loadingText;
  final Widget Function(BuildContext context, T data, Future<void> Function() reload) builder;
  const SectionLoader({super.key, required this.load, required this.loadingText, required this.builder});

  @override
  State<SectionLoader<T>> createState() => _SectionLoaderState<T>();
}

class _SectionLoaderState<T> extends State<SectionLoader<T>> with WidgetsBindingObserver {
  T? _data;
  Object? _error;
  bool _loading = true;
  Timer? _timer;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _reload();
    // The web portal refreshes every minute; do the same here (quietly) so a leave approval,
    // a teacher's reply, new marks or a payment show up without logging out and in again.
    _timer = Timer.periodic(const Duration(seconds: 60), (_) => _silentReload());
  }

  @override
  void dispose() {
    _timer?.cancel();
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) _silentReload();
  }

  // Reload without a spinner; keep what is on screen if the attempt fails.
  Future<void> _silentReload() async {
    if (!mounted || _loading) return;
    try {
      final d = await widget.load();
      if (!mounted) return;
      setState(() {
        _data = d;
        _error = null;   // photos are NOT asked for again here (that made every picture download every time)
      });
    } catch (_) {
      // ignore: the next attempt (or pull-to-refresh) tries again
    }
  }

  Future<void> _reload() async {
    try {
      final d = await widget.load();
      if (!mounted) return;
      final refresh = _data != null;   // a pull-to-refresh: pictures may have changed, so they are loaded again
      setState(() {
        _data = d;
        _error = null;
        _loading = false;
        if (refresh) photoVersion = DateTime.now().millisecondsSinceEpoch;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = e;
        _loading = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    Widget body;
    if (_loading) {
      body = LoadingView(widget.loadingText);
    } else if (_data == null) {
      body = ErrorRetry(
        error: _error ?? 'Error',
        onRetry: () {
          setState(() => _loading = true);
          _reload();
        },
      );
    } else {
      body = widget.builder(context, _data as T, _reload);
    }
    return RefreshIndicator(
      color: AppColors.teal500,
      onRefresh: _reload,
      child: ListView(
        padding: const EdgeInsets.fromLTRB(16, 16, 16, 32),
        physics: const AlwaysScrollableScrollPhysics(),
        children: [body],
      ),
    );
  }
}
