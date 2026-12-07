buildStyle.params = [
  {
    name: "theme",
    type: "SELECT",
    default: "day",
    list: ["day", "night"],
    description: "colour theme",
  },
  {
    name: "safety",
    type: "FLOAT",
    default: 2,
    list: [0, 10, 0.5],
    displayName: "safety contour",
    description: "safety contour depth (m)",
  },
  {
    name: "rockSafety",
    type: "NUMBER",
    default: 5,
    list: [0, 10],
    displayName: "rock safety",
    description: "safety depth for rocks (m)",
  },
];
