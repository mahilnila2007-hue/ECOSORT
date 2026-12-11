/**
 * Waste Classification Mapping & Visual Analyzer Module
 * Maps ImageNet / MobileNet labels (and custom Teachable Machine labels)
 * into three hardware dustbin categories:
 *   - "bio"    -> Biodegradable Waste
 *   - "nonbio" -> Non-Biodegradable Waste
 *   - "metal"  -> Metal Waste
 */

window.WasteClassifier = (() => {
  // Specific multi-word or unambiguous overrides checked BEFORE general keywords
  const EXACT_OVERRIDES = [
    { pattern: /\b(wooden spoon|wood spoon|popsicle stick|chopstick)\b/i, category: "bio" },
    { pattern: /\b(paper cup|paper plate|paper bag|cardboard box|egg carton|milk carton)\b/i, category: "bio" },
    { pattern: /\b(tin can|soda can|beer can|pop can|aluminum can|aluminium can|spray can|oilcan|milk can)\b/i, category: "metal" },
    { pattern: /\b(water bottle|pop bottle|soda bottle|plastic bottle|pill bottle|wine bottle|beer bottle)\b/i, category: "nonbio" },
    { pattern: /\b(plastic bag|shopping bag|polythene|trash bag|garbage bag|ziploc)\b/i, category: "nonbio" },
    { pattern: /\b(metal|steel|aluminum|aluminium|iron|copper|brass|bronze|chrome|stainless|foil)\b/i, category: "metal" }
  ];

  const METAL_KEYWORDS = [
    "can", "tin", "aluminum", "aluminium", "steel", "iron", "copper", "brass",
    "bronze", "foil", "metal", "metallic", "wrench", "screwdriver", "hammer",
    "pliers", "scissors", "knife", "pocketknife", "table knife", "cleaver",
    "letter opener", "fork", "spoon", "ladle", "spatula", "frying pan", "wok",
    "kettle", "teapot", "coffeepot", "saucepan", "cauldron", "caldron",
    "dutch oven", "crock pot", "espresso maker", "waffle iron", "toaster",
    "buckle", "chain", "padlock", "combination lock", "nail", "screw", "bolt",
    "nut", "key", "coin", "safety pin", "thimble", "needle", "razor", "zipper",
    "hook", "barbell", "dumbbell", "bell", "gong", "chime", "cymbal", "trumpet",
    "saxophone", "sax", "trombone", "french horn", "cornet", "horn", "flute",
    "harmonica", "microphone", "tripod", "rim", "hubcap", "car wheel",
    "disk brake", "exhaust", "muffler", "bullet", "cartridge", "ashcan",
    "trash can", "steel drum", "oil filter", "radiator", "coil", "wire",
    "cable", "anchor", "anvil", "crowbar", "shovel", "spade", "hatchet", "ax",
    "axe", "saw", "clamp", "can opener", "corkscrew", "cocktail shaker",
    "strainer", "colander", "measuring cup", "magnetic compass", "manhole cover",
    "fire hydrant", "shopping cart", "wheelbarrow", "bicycle", "power drill",
    "chain saw", "lawn mower", "solar dish", "antenna", "stethoscope",
    "analog clock", "wall clock", "trophy", "shield", "sword", "revolver",
    "rifle", "cannon", "ashtray", "pail", "safe"
  ];

  const BIO_KEYWORDS = [
    "banana", "apple", "granny smith", "red delicious", "custard apple",
    "orange", "lemon", "lime", "pineapple", "strawberry", "pomegranate",
    "fig", "mango", "grape", "melon", "watermelon", "peach", "pear", "plum",
    "cherry", "kiwi", "papaya", "coconut", "avocado", "jackfruit", "tomato",
    "potato", "mashed potato", "baked potato", "onion", "garlic", "carrot",
    "corn", "ear", "broccoli", "cauliflower", "cabbage", "head cabbage",
    "lettuce", "spinach", "cucumber", "zucchini", "bell pepper", "pepper",
    "chili", "mushroom", "bolete", "agaric", "eggplant", "pumpkin", "squash",
    "acorn squash", "butternut squash", "spaghetti squash", "radish", "beet",
    "celery", "artichoke", "cardoon", "asparagus", "pea", "bean", "nut",
    "acorn", "chestnut", "buckeye", "bread", "french loaf", "bagel", "pretzel",
    "croissant", "bun", "cake", "pie", "potpie", "cookie", "biscuit", "pizza",
    "burger", "cheeseburger", "sandwich", "hotdog", "taco", "burrito", "rice",
    "pasta", "noodle", "carbonara", "meat", "meat loaf", "steak", "chicken",
    "fish", "egg", "cheese", "guacamole", "hot pot", "trifle", "dough",
    "leaf", "leaves", "flower", "daisy", "rose", "sunflower", "plant",
    "grass", "hay", "straw", "wood", "wooden", "log", "bark", "twig",
    "branch", "lumber", "bamboo", "paper", "cardboard", "carton", "envelope",
    "book", "book jacket", "comic book", "menu", "newspaper", "magazine",
    "notebook", "tissue", "napkin", "towel", "toilet tissue", "paper towel",
    "coffee", "espresso", "tea", "peel", "core", "shell", "feather", "cotton",
    "wool", "cork", "matchstick", "toothpick", "compost", "fruit", "vegetable",
    "food", "organic", "biodegradable", "crate", "barrel"
  ];

  const NONBIO_KEYWORDS = [
    "bottle", "plastic", "polythene", "bag", "wrapper", "packaging",
    "styrofoam", "foam", "cup", "mug", "glass", "beer glass", "goblet",
    "jar", "jug", "pitcher", "vase", "bowl", "plate", "syringe",
    "toothbrush", "comb", "hairbrush", "sponge", "rubber", "tire", "shoe",
    "sneaker", "sandal", "boot", "glove", "mask", "sunglasses", "glasses",
    "goggles", "helmet", "pen", "ballpoint", "marker", "pencil", "eraser",
    "ruler", "tape", "cd", "dvd", "cassette", "battery", "bulb", "lightbulb",
    "lamp", "phone", "cellphone", "smartphone", "laptop", "computer",
    "keyboard", "mouse", "monitor", "screen", "remote", "controller",
    "headphone", "earphone", "charger", "adapter", "circuit", "printer",
    "camera", "toy", "lego", "balloon", "umbrella", "backpack", "suitcase",
    "tub", "spray", "detergent", "shampoo", "lotion", "perfume", "cosmetic",
    "lipstick", "packet", "pouch", "sachet", "nylon", "polyester", "vinyl",
    "acrylic", "synthetic", "ceramic", "porcelain", "brick", "tile",
    "concrete", "tray", "bucket", "non-biodegradable", "nonbio"
  ];

  function matchesKeyword(label, keyword) {
    const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(`\\b${escaped}s?\\b`, "i");
    return regex.test(label);
  }

  /**
   * Maps a label string to "bio", "nonbio", "metal", or null if unknown.
   */
  function mapLabelToCategoryStrict(rawLabel) {
    const label = String(rawLabel || "").toLowerCase();

    // Direct custom model / Teachable Machine class names
    if (/\bnon[\s_-]?bio/.test(label) || label.includes("plastic")) {
      return "nonbio";
    }
    if (label.includes("biodegradable") || label === "bio" || label.includes("organic")) {
      return "bio";
    }

    // Check explicit multi-word overrides first
    for (const rule of EXACT_OVERRIDES) {
      if (rule.pattern.test(label)) {
        return rule.category;
      }
    }

    for (const kw of BIO_KEYWORDS) {
      if (matchesKeyword(label, kw)) return "bio";
    }

    for (const kw of METAL_KEYWORDS) {
      if (matchesKeyword(label, kw)) return "metal";
    }

    for (const kw of NONBIO_KEYWORDS) {
      if (matchesKeyword(label, kw)) return "nonbio";
    }

    return null;
  }

  /**
   * Public mapper returning "bio", "nonbio", or "metal" (defaults to "nonbio" when called standalone).
   */
  function mapLabelToCategory(rawLabel) {
    return mapLabelToCategoryStrict(rawLabel) || "nonbio";
  }

  /**
   * Convert MobileNet predictions array into normalized 3-bin scores.
   * Only mapped waste classes vote directly; unmapped classes fall back to visual
   * HSV/sheen analysis instead of blindly dumping everything into Non-Biodegradable.
   */
  function aggregateMobileNetPredictions(predictions, imageElement = null) {
    const scores = { bio: 0, nonbio: 0, metal: 0 };
    let matchedWeight = 0;

    if (!predictions || predictions.length === 0) {
      if (imageElement) {
        return analyzeImageHeuristic(imageElement);
      }
      return {
        category: "nonbio",
        detectedLabel: "Unrecognized object",
        scores: { bio: 33, nonbio: 34, metal: 33 },
        source: "MobileNet AI"
      };
    }

    const mappedDetails = [];
    for (const pred of predictions) {
      const cat = mapLabelToCategoryStrict(pred.className);
      const shortName = pred.className.split(",")[0].trim();
      if (cat) {
        scores[cat] += pred.probability;
        matchedWeight += pred.probability;
        mappedDetails.push(`${shortName}->${cat}`);
      } else {
        mappedDetails.push(`${shortName}->?`);
      }
    }

    // If MobileNet had low or zero matched waste keywords, blend in visual color/sheen heuristic
    if (imageElement && matchedWeight < 0.25) {
      const visual = analyzeImageHeuristic(imageElement);
      const heuristicWeight = Math.max(0.4, 1 - matchedWeight);
      scores.bio += (visual.scores.bio / 100) * heuristicWeight;
      scores.nonbio += (visual.scores.nonbio / 100) * heuristicWeight;
      scores.metal += (visual.scores.metal / 100) * heuristicWeight;
    } else if (matchedWeight === 0) {
      // No imageElement provided & no keyword match
      scores.bio = 0.33;
      scores.nonbio = 0.34;
      scores.metal = 0.33;
    }

    const total = scores.bio + scores.nonbio + scores.metal || 1;
    const pct = {
      bio: Math.round((scores.bio / total) * 100),
      nonbio: Math.round((scores.nonbio / total) * 100),
      metal: Math.round((scores.metal / total) * 100)
    };

    const diff = 100 - (pct.bio + pct.nonbio + pct.metal);
    const topCategory = Object.entries(scores).sort((a, b) => b[1] - a[1])[0][0];
    pct[topCategory] = Math.max(0, Math.min(100, pct[topCategory] + diff));

    const topPred = predictions[0];
    const cleanLabel = topPred.className.split(",")[0].trim();

    return {
      category: topCategory,
      detectedLabel: `${cleanLabel} (${Math.round(topPred.probability * 100)}% object match)`,
      scores: pct,
      source: matchedWeight >= 0.25 ? "MobileNet AI" : "MobileNet AI + Visual Analysis",
      debugMatches: mappedDetails
    };
  }

  /**
   * Convert Teachable Machine predictions into 3-bin result.
   */
  function aggregateTeachableMachinePredictions(predictions) {
    const scores = { bio: 0, nonbio: 0, metal: 0 };
    let topPred = predictions[0];

    for (const pred of predictions) {
      if (pred.probability > (topPred?.probability || 0)) {
        topPred = pred;
      }
      const cat = mapLabelToCategory(pred.className);
      scores[cat] += pred.probability;
    }

    const total = scores.bio + scores.nonbio + scores.metal || 1;
    const pct = {
      bio: Math.round((scores.bio / total) * 100),
      nonbio: Math.round((scores.nonbio / total) * 100),
      metal: Math.round((scores.metal / total) * 100)
    };

    const topCategory = Object.entries(scores).sort((a, b) => b[1] - a[1])[0][0];
    return {
      category: topCategory,
      detectedLabel: `${topPred?.className || "Custom Class"} (${Math.round((topPred?.probability || 0) * 100)}%)`,
      scores: pct,
      source: "Teachable Machine"
    };
  }

  /**
   * Convert RGB [0..255] to HSV (h: 0..360, s: 0..1, v: 0..1).
   */
  function rgbToHsv(r, g, b) {
    const rn = r / 255;
    const gn = g / 255;
    const bn = b / 255;
    const max = Math.max(rn, gn, bn);
    const min = Math.min(rn, gn, bn);
    const d = max - min;

    let h = 0;
    if (d !== 0) {
      if (max === rn) h = ((gn - bn) / d) % 6;
      else if (max === gn) h = (bn - rn) / d + 2;
      else h = (rn - gn) / d + 4;
      h = Math.round(h * 60);
      if (h < 0) h += 360;
    }
    const s = max === 0 ? 0 : d / max;
    return { h, s, v: max };
  }

  /**
   * Visual HSV + Metallic Sheen Analyzer (used offline or when object labels are unmapped).
   */
  function analyzeImageHeuristic(imageElement) {
    const canvas = document.createElement("canvas");
    const size = 64;
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(imageElement, 0, 0, size, size);
    const { data } = ctx.getImageData(0, 0, size, size);

    let organicScore = 0;
    let metallicScore = 0;
    let syntheticScore = 0;
    let counted = 0;

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const i = (y * size + x) * 4;
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        const a = data[i + 3];
        if (a < 40) continue;

        const { h, s, v } = rgbToHsv(r, g, b);

        // Skip pure white background and deep shadow pixels
        if ((s < 0.08 && v > 0.90) || v < 0.09) continue;
        counted++;

        // Neighbor luminance contrast helps detect shiny metallic specular edges
        let contrast = 0;
        if (x > 0) {
          const prev = (y * size + (x - 1)) * 4;
          const prevLum = (data[prev] + data[prev + 1] + data[prev + 2]) / (3 * 255);
          contrast = Math.abs(v - prevLum);
        }

        // 1. Metallic profile: low saturation grey/silver/chrome/steel + highlights
        if (s < 0.20 && v >= 0.16 && v <= 0.92) {
          metallicScore += contrast > 0.12 ? 1.5 : 1.0;
        }
        // Cool steel/tin tint with subtle highlight
        else if (s < 0.30 && b >= r && contrast > 0.14) {
          metallicScore += 1.2;
        }
        // 2. Biodegradable profile: greens, yellows, earthy browns, cardboard/paper, natural fruit tones
        else if (
          (h >= 18 && h <= 155 && s <= 0.78) || // browns, yellows, greens, cardboard, leaves
          ((h <= 18 || h >= 342) && s >= 0.20 && s <= 0.78 && v <= 0.85) || // apples, tomatoes, natural reds
          (s < 0.22 && r >= b && v > 0.60) // off-white/kraft paper/tissue
        ) {
          organicScore += 1.0;
        }
        // 3. Synthetic / Non-Biodegradable profile: vivid blues, cyans, magentas, neon/high-sat plastics
        else {
          syntheticScore += s > 0.65 ? 1.3 : 1.0;
        }
      }
    }

    if (counted === 0) counted = 1;
    const raw = {
      bio: organicScore / counted + 0.08,
      nonbio: syntheticScore / counted + 0.08,
      metal: metallicScore / counted + 0.08
    };
    const total = raw.bio + raw.nonbio + raw.metal;
    const scores = {
      bio: Math.round((raw.bio / total) * 100),
      nonbio: Math.round((raw.nonbio / total) * 100),
      metal: Math.round((raw.metal / total) * 100)
    };
    const diff = 100 - (scores.bio + scores.nonbio + scores.metal);
    const topCategory = Object.entries(scores).sort((a, b) => b[1] - a[1])[0][0];
    scores[topCategory] = Math.max(0, Math.min(100, scores[topCategory] + diff));

    const labelHint =
      topCategory === "bio"
        ? "Organic / paper / natural tones detected"
        : topCategory === "metal"
          ? "Metallic grey / specular sheen detected"
          : "Synthetic / polymer color profile detected";

    return {
      category: topCategory,
      detectedLabel: `${labelHint} (Visual Analyzer)`,
      scores,
      source: "Visual Heuristic"
    };
  }

  return {
    mapLabelToCategory,
    aggregateMobileNetPredictions,
    aggregateTeachableMachinePredictions,
    analyzeImageHeuristic
  };
})();
