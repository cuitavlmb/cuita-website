import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../l10n.dart';
import '../services/push.dart';
import '../state/app_state.dart';
import 'ads_screen.dart';
import 'buy_screens.dart';
import 'chat_screens.dart';
import 'market_screens.dart';
import 'profile_screens.dart';
import 'sell_screens.dart';

/// Instagram-style bottom bar with 4 tabs. Farmers: Sell · Market · Ads · Profile. Buyers: Buy · Market · Ads · Profile.
class HomeShell extends StatefulWidget {
  const HomeShell({super.key});
  @override
  State<HomeShell> createState() => _HomeShellState();
}

class _HomeShellState extends State<HomeShell> {
  // kept across rebuilds, so switching the language in Profile does not jump back to the first tab
  static int _lastTab = 0;
  static int? _lastUser;
  late int tab;

  @override
  void initState() {
    super.initState();
    final uid = context.read<AppState>().user?.id;
    if (uid != _lastUser) { _lastUser = uid; _lastTab = 0; }
    tab = _lastTab;
    PushService.instance.onOpen = _openFromNotification;
  }

  void _openFromNotification(Map<String, dynamic> d) {
    if (!mounted) return;
    final id = int.tryParse('${d['chatId'] ?? d['postId'] ?? d['itemId'] ?? ''}');
    switch (d['type']) {
      case 'chat': if (id != null) Navigator.push(context, MaterialPageRoute(builder: (_) => ChatScreen(chatId: id)));
      case 'post': if (id != null) Navigator.push(context, MaterialPageRoute(builder: (_) => PostDetailScreen(postId: id)));
      case 'price': if (id != null) Navigator.push(context, MaterialPageRoute(builder: (_) => ItemPriceScreen(itemId: id)));
      default: Navigator.push(context, MaterialPageRoute(builder: (_) => const NotificationsScreen()));
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = context.watch<AppState>();
    final farmer = s.user!.isFarmer;
    final pages = [farmer ? const MyPostsScreen() : const FeedScreen(), const MarketsScreen(), const AdsScreen(), const ProfileScreen()];
    final titles = [context.tr(farmer ? 'my_posts' : 'near_you'), context.tr('markets'), context.tr('ads'), context.tr('profile')];
    return Scaffold(
      appBar: AppBar(
        title: Text(tab == 0 ? '🌾 ${titles[0]}' : titles[tab]),
        actions: [
          _Badge(count: s.unreadNotifications, child: IconButton(iconSize: 28, tooltip: context.tr('notifications'), icon: const Icon(Icons.notifications_outlined),
              onPressed: () => Navigator.push(context, MaterialPageRoute(builder: (_) => const NotificationsScreen())).then((_) => s.refreshBadges()))),
          _Badge(count: s.unreadChats, child: IconButton(iconSize: 28, tooltip: context.tr('chats'), icon: const Icon(Icons.chat_bubble_outline),
              onPressed: () => Navigator.push(context, MaterialPageRoute(builder: (_) => const ChatListScreen())).then((_) => s.refreshBadges()))),
          const SizedBox(width: 4),
        ],
      ),
      body: IndexedStack(index: tab, children: pages),
      bottomNavigationBar: NavigationBar(
        selectedIndex: tab,
        onDestinationSelected: (i) => setState(() => tab = _lastTab = i),
        destinations: [
          NavigationDestination(icon: Icon(farmer ? Icons.storefront_outlined : Icons.shopping_basket_outlined), selectedIcon: Icon(farmer ? Icons.storefront : Icons.shopping_basket), label: context.tr(farmer ? 'sell' : 'buy')),
          NavigationDestination(icon: const Icon(Icons.bar_chart_outlined), selectedIcon: const Icon(Icons.bar_chart), label: context.tr('market')),
          NavigationDestination(icon: const Icon(Icons.campaign_outlined), selectedIcon: const Icon(Icons.campaign), label: context.tr('ads')),
          NavigationDestination(icon: const Icon(Icons.person_outline), selectedIcon: const Icon(Icons.person), label: context.tr('profile')),
        ],
      ),
    );
  }
}

class _Badge extends StatelessWidget {
  final int count;
  final Widget child;
  const _Badge({required this.count, required this.child});
  @override
  Widget build(BuildContext context) => count == 0 ? child : Badge(label: Text(count > 99 ? '99+' : '$count'), offset: const Offset(-6, 6), child: child);
}
