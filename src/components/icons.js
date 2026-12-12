import {
  BadgeCheck, BookOpen, Briefcase, CalendarDays, GraduationCap, HandHeart, HeartPulse, IdCard, Landmark, MapPin,
  Flame, HandCoins, Hammer, House, Percent, PersonStanding, Sparkles, ScrollText, Tractor, User, Users, Wallet, Wheat,
} from 'lucide-react';

export const SCHEME_ICONS = {
  graduation: GraduationCap,
  book: BookOpen,
  health: HeartPulse,
  elderly: PersonStanding,
  widow: HandHeart,
  farmer: Wheat,
  women: Sparkles,
  pension: HandCoins,
  kisan: Wheat,
  gas: Flame,
  house: House,
};

export const FIELD_ICONS = {
  age: CalendarDays,
  gender: User,
  state: MapPin,
  category: Users,
  annual_income: Wallet,
  marital_status: HandHeart,
  occupation: Briefcase,
  bpl: BadgeCheck,
  has_ration_card: IdCard,
  owns_land: Tractor,
  student_level: GraduationCap,
  class12_percentage: Percent,
  has_lpg: Flame,
  house_type: House,
};

export const SITUATION_ICONS = {
  student: GraduationCap,
  elderly: PersonStanding,
  widow: HandHeart,
  farmer: Wheat,
  health: HeartPulse,
  women: Sparkles,
  workers: Hammer,
  home: House,
};

export { Landmark, ScrollText };
