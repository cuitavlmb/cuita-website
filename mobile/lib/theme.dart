import 'package:flutter/material.dart';

/// Big, clear, green: large text and buttons for people new to phones.
class AppTheme {
  static const green = Color(0xFF2E7D32);
  static const greenLight = Color(0xFFE8F5E9);
  static const orange = Color(0xFFEF6C00);
  static const bg = Color(0xFFF7F8F3);

  static ThemeData get theme {
    final base = ThemeData(useMaterial3: true, colorScheme: ColorScheme.fromSeed(seedColor: green, primary: green, secondary: orange, surface: Colors.white));
    return base.copyWith(
      scaffoldBackgroundColor: bg,
      textTheme: base.textTheme.copyWith(
        bodyLarge: base.textTheme.bodyLarge?.copyWith(fontSize: 18),
        bodyMedium: base.textTheme.bodyMedium?.copyWith(fontSize: 16),
        titleMedium: base.textTheme.titleMedium?.copyWith(fontSize: 18, fontWeight: FontWeight.w600),
        titleLarge: base.textTheme.titleLarge?.copyWith(fontSize: 22, fontWeight: FontWeight.bold),
      ),
      appBarTheme: const AppBarTheme(backgroundColor: green, foregroundColor: Colors.white, centerTitle: false, titleTextStyle: TextStyle(fontSize: 21, fontWeight: FontWeight.bold, color: Colors.white)),
      elevatedButtonTheme: ElevatedButtonThemeData(style: ElevatedButton.styleFrom(
        backgroundColor: green, foregroundColor: Colors.white, minimumSize: const Size.fromHeight(56),
        textStyle: const TextStyle(fontSize: 19, fontWeight: FontWeight.bold), shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)))),
      outlinedButtonTheme: OutlinedButtonThemeData(style: OutlinedButton.styleFrom(
        foregroundColor: green, minimumSize: const Size.fromHeight(52), side: const BorderSide(color: green, width: 1.5),
        textStyle: const TextStyle(fontSize: 17, fontWeight: FontWeight.w600), shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)))),
      inputDecorationTheme: InputDecorationTheme(
        filled: true, fillColor: Colors.white, contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 18),
        border: OutlineInputBorder(borderRadius: BorderRadius.circular(14)), labelStyle: const TextStyle(fontSize: 17)),
      cardTheme: CardThemeData(color: Colors.white, elevation: 0, margin: EdgeInsets.zero, shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16), side: const BorderSide(color: Color(0xFFE1E6DC)))),
      navigationBarTheme: NavigationBarThemeData(
        height: 72, indicatorColor: greenLight,
        labelTextStyle: WidgetStateProperty.all(const TextStyle(fontSize: 14, fontWeight: FontWeight.w600)),
        iconTheme: WidgetStateProperty.resolveWith((s) => IconThemeData(size: 30, color: s.contains(WidgetState.selected) ? green : Colors.black54))),
    );
  }
}
