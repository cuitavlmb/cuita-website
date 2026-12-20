// The markets and items the app starts with. Admin can add/rename items later in the admin panel.
// `agmark` lists the commodity names used by the Agmarknet daily price data (data.gov.in); items without it
// (animals, tools...) show the price range from posts made in the app instead.

export interface MarketSeed { key: string; en: string; kn: string; emoji: string; sort: number }
/** How Agmarknet quotes the price: per quintal (default), per animal, or some other unit (e.g. per 1000 coconuts). */
export type PriceBasis = "quintal" | "head" | "other";
export interface ItemSeed { key: string; market: string; en: string; kn: string; emoji: string; unit: string; agmark?: string[]; basis?: PriceBasis }

/** Bump when the agmark names / price basis of seeded items change: db.ts then merges them into existing databases once. */
export const CATALOG_VERSION = 3;

export const UNITS = ["kg", "quintal", "ton", "count", "litre", "dozen", "bunch", "acre"] as const;
export type Unit = (typeof UNITS)[number];
/** How many kg one unit is, for comparing prices per kg (null: not a weight). */
export const KG_PER_UNIT: Record<string, number | null> = { kg: 1, quintal: 100, ton: 1000, count: null, litre: null, dozen: null, bunch: null, acre: null };

export const MARKETS: MarketSeed[] = [
  { key: "vegetables", en: "Vegetables", kn: "ತರಕಾರಿ", emoji: "🥬", sort: 1 },
  { key: "fruits", en: "Fruits", kn: "ಹಣ್ಣುಗಳು", emoji: "🍌", sort: 2 },
  { key: "grains", en: "Grains & Pulses", kn: "ಧಾನ್ಯ ಮತ್ತು ಬೇಳೆ", emoji: "🌾", sort: 3 },
  { key: "plantation", en: "Plantation & Spices", kn: "ತೋಟ ಮತ್ತು ಸಾಂಬಾರ", emoji: "🥥", sort: 4 },
  { key: "flowers", en: "Flowers", kn: "ಹೂವುಗಳು", emoji: "🌼", sort: 5 },
  { key: "animals", en: "Animals", kn: "ಪಶುಗಳು", emoji: "🐄", sort: 6 },
  { key: "dairy", en: "Milk & Dairy", kn: "ಹಾಲು ಮತ್ತು ಹೈನು", emoji: "🥛", sort: 7 },
  { key: "seeds", en: "Seeds & Plants", kn: "ಬೀಜ ಮತ್ತು ಸಸಿ", emoji: "🌱", sort: 8 },
  { key: "tools", en: "Farm Tools", kn: "ಕೃಷಿ ಉಪಕರಣ", emoji: "🚜", sort: 9 },
];

export const ITEMS: ItemSeed[] = [
  // Vegetables
  { key: "tomato", market: "vegetables", en: "Tomato", kn: "ಟೊಮೆಟೊ", emoji: "🍅", unit: "kg", agmark: ["Tomato"] },
  { key: "onion", market: "vegetables", en: "Onion", kn: "ಈರುಳ್ಳಿ", emoji: "🧅", unit: "kg", agmark: ["Onion"] },
  { key: "potato", market: "vegetables", en: "Potato", kn: "ಆಲೂಗಡ್ಡೆ", emoji: "🥔", unit: "kg", agmark: ["Potato"] },
  { key: "brinjal", market: "vegetables", en: "Brinjal", kn: "ಬದನೆಕಾಯಿ", emoji: "🍆", unit: "kg", agmark: ["Brinjal"] },
  { key: "green_chilli", market: "vegetables", en: "Green Chilli", kn: "ಹಸಿ ಮೆಣಸಿನಕಾಯಿ", emoji: "🌶️", unit: "kg", agmark: ["Green Chilli"] },
  { key: "cabbage", market: "vegetables", en: "Cabbage", kn: "ಎಲೆಕೋಸು", emoji: "🥬", unit: "kg", agmark: ["Cabbage"] },
  { key: "cauliflower", market: "vegetables", en: "Cauliflower", kn: "ಹೂಕೋಸು", emoji: "🥦", unit: "kg", agmark: ["Cauliflower"] },
  { key: "carrot", market: "vegetables", en: "Carrot", kn: "ಕ್ಯಾರೆಟ್", emoji: "🥕", unit: "kg", agmark: ["Carrot"] },
  { key: "beans", market: "vegetables", en: "Beans", kn: "ಹುರುಳಿಕಾಯಿ", emoji: "🫛", unit: "kg", agmark: ["Beans", "Bunch Beans"] },
  { key: "ladies_finger", market: "vegetables", en: "Ladies Finger", kn: "ಬೆಂಡೆಕಾಯಿ", emoji: "🫑", unit: "kg", agmark: ["Bhindi(Ladies Finger)", "Ladies Finger"] },
  { key: "bitter_gourd", market: "vegetables", en: "Bitter Gourd", kn: "ಹಾಗಲಕಾಯಿ", emoji: "🥒", unit: "kg", agmark: ["Bitter gourd"] },
  { key: "cucumber", market: "vegetables", en: "Cucumber", kn: "ಸೌತೆಕಾಯಿ", emoji: "🥒", unit: "kg", agmark: ["Cucumbar(Kheera)", "Cucumber(Kheera)", "Cucumber"] },
  { key: "drumstick", market: "vegetables", en: "Drumstick", kn: "ನುಗ್ಗೆಕಾಯಿ", emoji: "🥢", unit: "kg", agmark: ["Drumstick"] },
  { key: "coriander", market: "vegetables", en: "Coriander Leaves", kn: "ಕೊತ್ತಂಬರಿ ಸೊಪ್ಪು", emoji: "🌿", unit: "bunch", agmark: ["Coriander(Leaves)"] },
  { key: "garlic", market: "vegetables", en: "Garlic", kn: "ಬೆಳ್ಳುಳ್ಳಿ", emoji: "🧄", unit: "kg", agmark: ["Garlic"] },
  { key: "ginger", market: "vegetables", en: "Ginger", kn: "ಶುಂಠಿ", emoji: "🫚", unit: "kg", agmark: ["Ginger(Green)", "Ginger(Dry)"] },
  // Fruits
  { key: "banana", market: "fruits", en: "Banana", kn: "ಬಾಳೆಹಣ್ಣು", emoji: "🍌", unit: "kg", agmark: ["Banana", "Banana - Green"] },
  { key: "mango", market: "fruits", en: "Mango", kn: "ಮಾವಿನಹಣ್ಣು", emoji: "🥭", unit: "kg", agmark: ["Mango", "Mango (Raw-Ripe)"] },
  { key: "pomegranate", market: "fruits", en: "Pomegranate", kn: "ದಾಳಿಂಬೆ", emoji: "🍎", unit: "kg", agmark: ["Pomegranate"] },
  { key: "grapes", market: "fruits", en: "Grapes", kn: "ದ್ರಾಕ್ಷಿ", emoji: "🍇", unit: "kg", agmark: ["Grapes"] },
  { key: "papaya", market: "fruits", en: "Papaya", kn: "ಪಪ್ಪಾಯಿ", emoji: "🍈", unit: "kg", agmark: ["Papaya"] },
  { key: "watermelon", market: "fruits", en: "Watermelon", kn: "ಕಲ್ಲಂಗಡಿ", emoji: "🍉", unit: "kg", agmark: ["Water Melon"] },
  { key: "sapota", market: "fruits", en: "Sapota (Chikku)", kn: "ಸಪೋಟ", emoji: "🟤", unit: "kg", agmark: ["Chikoos(Sapota)", "Sapota"] },
  { key: "guava", market: "fruits", en: "Guava", kn: "ಸೀಬೆಹಣ್ಣು", emoji: "🍐", unit: "kg", agmark: ["Guava"] },
  { key: "lemon", market: "fruits", en: "Lemon", kn: "ನಿಂಬೆಹಣ್ಣು", emoji: "🍋", unit: "count", agmark: ["Lemon", "Lime"], basis: "other" },
  { key: "pineapple", market: "fruits", en: "Pineapple", kn: "ಅನಾನಸ್", emoji: "🍍", unit: "kg", agmark: ["Pineapple"] },
  // Grains & pulses
  { key: "paddy", market: "grains", en: "Paddy", kn: "ಭತ್ತ", emoji: "🌾", unit: "quintal", agmark: ["Paddy(Dhan)(Common)", "Paddy(Dhan)(Basmati)", "Paddy(Common)"] },
  { key: "rice", market: "grains", en: "Rice", kn: "ಅಕ್ಕಿ", emoji: "🍚", unit: "quintal", agmark: ["Rice"] },
  { key: "ragi", market: "grains", en: "Ragi", kn: "ರಾಗಿ", emoji: "🟫", unit: "quintal", agmark: ["Ragi(Finger Millet)"] },
  { key: "jowar", market: "grains", en: "Jowar", kn: "ಜೋಳ", emoji: "🌾", unit: "quintal", agmark: ["Jowar(Sorghum)"] },
  { key: "maize", market: "grains", en: "Maize", kn: "ಮೆಕ್ಕೆಜೋಳ", emoji: "🌽", unit: "quintal", agmark: ["Maize"] },
  { key: "wheat", market: "grains", en: "Wheat", kn: "ಗೋಧಿ", emoji: "🌾", unit: "quintal", agmark: ["Wheat"] },
  { key: "tur", market: "grains", en: "Tur Dal (Red Gram)", kn: "ತೊಗರಿ", emoji: "🫘", unit: "quintal", agmark: ["Arhar (Tur/Red Gram)(Whole)", "Red gram/Arhar/Tur(whole)"] },
  { key: "bengal_gram", market: "grains", en: "Bengal Gram", kn: "ಕಡಲೆ", emoji: "🫘", unit: "quintal", agmark: ["Bengal Gram(Gram)(Whole)"] },
  { key: "green_gram", market: "grains", en: "Green Gram", kn: "ಹೆಸರು ಕಾಳು", emoji: "🟢", unit: "quintal", agmark: ["Green Gram(Moong)(Whole)"] },
  { key: "groundnut", market: "grains", en: "Groundnut", kn: "ಕಡಲೆಕಾಯಿ", emoji: "🥜", unit: "quintal", agmark: ["Groundnut", "Ground Nut Seed"] },
  { key: "cotton", market: "grains", en: "Cotton", kn: "ಹತ್ತಿ", emoji: "☁️", unit: "quintal", agmark: ["Cotton"] },
  { key: "sunflower", market: "grains", en: "Sunflower Seed", kn: "ಸೂರ್ಯಕಾಂತಿ", emoji: "🌻", unit: "quintal", agmark: ["Sunflower", "Sunflower/Sunflower Seed"] },
  // Plantation & spices
  { key: "arecanut", market: "plantation", en: "Arecanut", kn: "ಅಡಿಕೆ", emoji: "🌰", unit: "quintal", agmark: ["Arecanut(Betelnut/Supari)"] },
  { key: "coconut", market: "plantation", en: "Coconut", kn: "ತೆಂಗಿನಕಾಯಿ", emoji: "🥥", unit: "count", agmark: ["Coconut", "Coconut Seed"], basis: "other" },
  { key: "coffee", market: "plantation", en: "Coffee", kn: "ಕಾಫಿ", emoji: "☕", unit: "kg", agmark: ["Coffee"] },
  { key: "dry_chilli", market: "plantation", en: "Dry Chilli", kn: "ಒಣ ಮೆಣಸಿನಕಾಯಿ", emoji: "🌶️", unit: "quintal", agmark: ["Dry Chillies"] },
  { key: "turmeric", market: "plantation", en: "Turmeric", kn: "ಅರಿಶಿನ", emoji: "🟡", unit: "quintal", agmark: ["Turmeric"] },
  { key: "pepper", market: "plantation", en: "Black Pepper", kn: "ಕಾಳುಮೆಣಸು", emoji: "⚫", unit: "kg", agmark: ["Black pepper", "Pepper garbled", "Pepper ungarbled"] },
  { key: "cardamom", market: "plantation", en: "Cardamom", kn: "ಏಲಕ್ಕಿ", emoji: "🟩", unit: "kg", agmark: ["Cardamoms"] },
  { key: "sugarcane", market: "plantation", en: "Sugarcane", kn: "ಕಬ್ಬು", emoji: "🎋", unit: "ton", agmark: ["Sugarcane"] },
  { key: "jaggery", market: "plantation", en: "Jaggery", kn: "ಬೆಲ್ಲ", emoji: "🟧", unit: "quintal", agmark: ["Gur(Jaggery)"] },
  // Flowers
  { key: "rose", market: "flowers", en: "Rose", kn: "ಗುಲಾಬಿ", emoji: "🌹", unit: "kg", agmark: ["Rose(Loose)", "Rose(Local)"] },
  { key: "marigold", market: "flowers", en: "Marigold", kn: "ಚೆಂಡು ಹೂ", emoji: "🌼", unit: "kg", agmark: ["Marigold(Calcutta)", "Marigold(loose)"] },
  { key: "jasmine", market: "flowers", en: "Jasmine", kn: "ಮಲ್ಲಿಗೆ", emoji: "🤍", unit: "kg", agmark: ["Jasmine"] },
  { key: "chrysanthemum", market: "flowers", en: "Chrysanthemum (Sevanthi)", kn: "ಸೇವಂತಿಗೆ", emoji: "🌻", unit: "kg", agmark: ["Chrysanthemum(Loose)", "Chrysanthemum"] },
  { key: "kanakambara", market: "flowers", en: "Kanakambara", kn: "ಕನಕಾಂಬರ", emoji: "🧡", unit: "kg", agmark: ["Kanakambar"] },
  // Animals
  { key: "cow", market: "animals", en: "Cow", kn: "ಹಸು", emoji: "🐄", unit: "count", agmark: ["Cow", "Calf"], basis: "head" },
  { key: "buffalo", market: "animals", en: "Buffalo", kn: "ಎಮ್ಮೆ", emoji: "🐃", unit: "count", agmark: ["She Buffalo", "He Buffalo", "Buffalo"], basis: "head" },
  { key: "ox", market: "animals", en: "Ox / Bullock", kn: "ಎತ್ತು", emoji: "🐂", unit: "count", agmark: ["Ox", "Bull", "Bullock"], basis: "head" },
  { key: "goat", market: "animals", en: "Goat", kn: "ಮೇಕೆ", emoji: "🐐", unit: "count", agmark: ["Goat"], basis: "head" },
  { key: "sheep", market: "animals", en: "Sheep", kn: "ಕುರಿ", emoji: "🐑", unit: "count", agmark: ["Sheep"], basis: "head" },
  { key: "hen", market: "animals", en: "Country Chicken", kn: "ನಾಟಿ ಕೋಳಿ", emoji: "🐓", unit: "count" },
  // Dairy
  { key: "milk", market: "dairy", en: "Milk", kn: "ಹಾಲು", emoji: "🥛", unit: "litre" },
  { key: "ghee", market: "dairy", en: "Ghee", kn: "ತುಪ್ಪ", emoji: "🧈", unit: "kg" },
  { key: "curd", market: "dairy", en: "Curd", kn: "ಮೊಸರು", emoji: "🥣", unit: "litre" },
  { key: "eggs", market: "dairy", en: "Eggs", kn: "ಮೊಟ್ಟೆ", emoji: "🥚", unit: "dozen" },
  { key: "honey", market: "dairy", en: "Honey", kn: "ಜೇನುತುಪ್ಪ", emoji: "🍯", unit: "kg" },
  // Seeds & plants
  { key: "vegetable_seeds", market: "seeds", en: "Vegetable Seeds", kn: "ತರಕಾರಿ ಬೀಜ", emoji: "🌱", unit: "kg" },
  { key: "saplings", market: "seeds", en: "Fruit Saplings", kn: "ಹಣ್ಣಿನ ಸಸಿ", emoji: "🌳", unit: "count" },
  { key: "fodder", market: "seeds", en: "Fodder / Hay", kn: "ಮೇವು", emoji: "🌾", unit: "ton" },
  { key: "manure", market: "seeds", en: "Organic Manure", kn: "ಸಾವಯವ ಗೊಬ್ಬರ", emoji: "💩", unit: "ton" },
  // Tools
  { key: "tractor", market: "tools", en: "Tractor", kn: "ಟ್ರಾಕ್ಟರ್", emoji: "🚜", unit: "count" },
  { key: "sprayer", market: "tools", en: "Sprayer", kn: "ಸ್ಪ್ರೇಯರ್", emoji: "💦", unit: "count" },
  { key: "pump", market: "tools", en: "Water Pump", kn: "ನೀರಿನ ಪಂಪ್", emoji: "⛽", unit: "count" },
  { key: "hand_tools", market: "tools", en: "Hand Tools", kn: "ಕೈ ಉಪಕರಣ", emoji: "⛏️", unit: "count" },
  // Added in catalog version 2 (names as they appear in Karnataka Agmarknet data)
  { key: "capsicum", market: "vegetables", en: "Capsicum", kn: "ದೊಣ್ಣೆ ಮೆಣಸಿನಕಾಯಿ", emoji: "🫑", unit: "kg", agmark: ["Capsicum", "Chilly Capsicum"] },
  { key: "beetroot", market: "vegetables", en: "Beetroot", kn: "ಬೀಟ್‌ರೂಟ್", emoji: "🟣", unit: "kg", agmark: ["Beetroot"] },
  { key: "bottle_gourd", market: "vegetables", en: "Bottle Gourd", kn: "ಸೋರೆಕಾಯಿ", emoji: "🍐", unit: "kg", agmark: ["Bottle gourd"] },
  { key: "ridge_gourd", market: "vegetables", en: "Ridge Gourd", kn: "ಹೀರೆಕಾಯಿ", emoji: "🥒", unit: "kg", agmark: ["Ridgeguard(Tori)"] },
  { key: "sweet_pumpkin", market: "vegetables", en: "Sweet Pumpkin", kn: "ಸಿಹಿ ಕುಂಬಳಕಾಯಿ", emoji: "🎃", unit: "kg", agmark: ["Sweet Pumpkin"] },
  { key: "green_peas", market: "vegetables", en: "Green Peas", kn: "ಹಸಿ ಬಟಾಣಿ", emoji: "🫛", unit: "kg", agmark: ["Green Peas", "Peas Wet"] },
  { key: "avarekai", market: "vegetables", en: "Field Beans (Avarekai)", kn: "ಅವರೆಕಾಯಿ", emoji: "🫘", unit: "kg", agmark: ["Green Avare(W)", "Chapparad Avare"] },
  { key: "orange", market: "fruits", en: "Orange", kn: "ಕಿತ್ತಳೆ", emoji: "🍊", unit: "kg", agmark: ["Orange"] },
  { key: "mousambi", market: "fruits", en: "Mousambi", kn: "ಮೂಸಂಬಿ", emoji: "🍋", unit: "kg", agmark: ["Mousambi(Sweet Lime)"] },
  { key: "apple", market: "fruits", en: "Apple", kn: "ಸೇಬು", emoji: "🍎", unit: "kg", agmark: ["Apple"] },
  { key: "bajra", market: "grains", en: "Bajra", kn: "ಸಜ್ಜೆ", emoji: "🌾", unit: "quintal", agmark: ["Bajra(Pearl Millet/Cumbu)", "Sajje"] },
  { key: "foxtail_millet", market: "grains", en: "Foxtail Millet (Navane)", kn: "ನವಣೆ", emoji: "🌾", unit: "quintal", agmark: ["Foxtail Millet(Navane)"] },
  { key: "black_gram", market: "grains", en: "Black Gram (Urad)", kn: "ಉದ್ದು", emoji: "⚫", unit: "quintal", agmark: ["Black Gram(Urd Beans)(Whole)"] },
  { key: "horse_gram", market: "grains", en: "Horse Gram", kn: "ಹುರುಳಿ", emoji: "🟤", unit: "quintal", agmark: ["Kulthi(Horse Gram)"] },
  { key: "soyabean", market: "grains", en: "Soyabean", kn: "ಸೋಯಾಬೀನ್", emoji: "🫘", unit: "quintal", agmark: ["Soyabean"] },
  { key: "sesame", market: "grains", en: "Sesame (Til)", kn: "ಎಳ್ಳು", emoji: "⚪", unit: "quintal", agmark: ["Sesamum(Sesame,Gingelly,Til)"] },
  { key: "copra", market: "plantation", en: "Copra", kn: "ಕೊಬ್ಬರಿ", emoji: "🥥", unit: "quintal", agmark: ["Copra"] },
  { key: "tender_coconut", market: "plantation", en: "Tender Coconut", kn: "ಎಳನೀರು", emoji: "🥥", unit: "count", agmark: ["Tender Coconut"], basis: "other" },
  // Added in catalog version 3 (Karnataka names seen in the live data, Dec 2026)
  { key: "radish", market: "vegetables", en: "Radish", kn: "ಮೂಲಂಗಿ", emoji: "🥕", unit: "kg", agmark: ["Raddish", "Radish"] },
  { key: "knol_khol", market: "vegetables", en: "Knol Khol", kn: "ನವಿಲುಕೋಸು", emoji: "🥬", unit: "kg", agmark: ["Knool Khol"] },
  { key: "ivy_gourd", market: "vegetables", en: "Ivy Gourd (Thondekai)", kn: "ತೊಂಡೆಕಾಯಿ", emoji: "🥒", unit: "kg", agmark: ["Thondekai"] },
  { key: "snake_gourd", market: "vegetables", en: "Snake Gourd", kn: "ಪಡವಲಕಾಯಿ", emoji: "🥒", unit: "kg", agmark: ["Snakeguard"] },
  { key: "chayote", market: "vegetables", en: "Chayote (Seeme Badane)", kn: "ಸೀಮೆಬದನೆಕಾಯಿ", emoji: "🍐", unit: "kg", agmark: ["Seemebadnekai"] },
  { key: "green_tur", market: "vegetables", en: "Green Tur Pods", kn: "ತೊಗರಿಕಾಯಿ", emoji: "🫛", unit: "kg", agmark: ["Thogrikai"] },
  { key: "cowpea", market: "vegetables", en: "Cowpea (Alasande)", kn: "ಅಲಸಂದೆ", emoji: "🫘", unit: "kg", agmark: ["Alasande Gram", "Alsandikai", "Cowpea(Lobia/Karamani)", "Cowpea(Veg)"] },
  { key: "sweet_potato", market: "vegetables", en: "Sweet Potato", kn: "ಗೆಣಸು", emoji: "🍠", unit: "kg", agmark: ["Sweet Potato"] },
  { key: "elephant_yam", market: "vegetables", en: "Elephant Yam", kn: "ಸುವರ್ಣಗಡ್ಡೆ", emoji: "🟫", unit: "kg", agmark: ["Elephant Yam(Suran)/Amorphophallus"] },
  { key: "white_pumpkin", market: "vegetables", en: "Ash Gourd (White Pumpkin)", kn: "ಬೂದುಕುಂಬಳಕಾಯಿ", emoji: "🍈", unit: "kg", agmark: ["White Pumpkin"] },
  { key: "muskmelon", market: "fruits", en: "Muskmelon", kn: "ಕರಬೂಜ", emoji: "🍈", unit: "kg", agmark: ["Karbuja(Musk Melon)"] },
  { key: "custard_apple", market: "fruits", en: "Custard Apple (Seetaphal)", kn: "ಸೀತಾಫಲ", emoji: "🍏", unit: "kg", agmark: ["Seetapal"] },
  { key: "tamarind", market: "plantation", en: "Tamarind", kn: "ಹುಣಸೆಹಣ್ಣು", emoji: "🟤", unit: "quintal", agmark: ["Tamarind Fruit"] },
  { key: "betel_leaves", market: "plantation", en: "Betel Leaves", kn: "ವೀಳ್ಯದೆಲೆ", emoji: "🍃", unit: "bunch", agmark: ["Betal Leaves"], basis: "other" },
  { key: "coriander_seed", market: "plantation", en: "Coriander Seed", kn: "ಕೊತ್ತಂಬರಿ ಬೀಜ", emoji: "🌰", unit: "quintal", agmark: ["Corriander seed"] },
  { key: "safflower", market: "grains", en: "Safflower", kn: "ಕುಸುಬೆ", emoji: "🌼", unit: "quintal", agmark: ["Safflower"] },
  { key: "mustard", market: "grains", en: "Mustard", kn: "ಸಾಸಿವೆ", emoji: "🟡", unit: "quintal", agmark: ["Mustard"] },
];
