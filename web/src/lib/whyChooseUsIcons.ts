import { BookOpen, Users, Trophy, Bus, Award, GraduationCap, Star, Heart, Shield, Music } from "lucide-react";
import type { LucideIcon } from "lucide-react";

// Shared between the public Facilities section and the Content Manager's
// Why-Choose-Us editor — the DB only stores this icon *name* (a plain string),
// so both sides need the same name -> component lookup to render it.
export const WHY_CHOOSE_US_ICONS: Record<string, LucideIcon> = {
  BookOpen,
  Users,
  Trophy,
  Bus,
  Award,
  GraduationCap,
  Star,
  Heart,
  Shield,
  Music,
};

export const WHY_CHOOSE_US_ICON_NAMES = Object.keys(WHY_CHOOSE_US_ICONS);
