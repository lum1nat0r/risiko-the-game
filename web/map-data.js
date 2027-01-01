// Risk board map data - territory positions and shapes
// Each territory: { id, name, x, y, radius, continent }

const TERRITORIES = [
    // North America (0-8)
    { id: 0, name: "Alaska", x: 80, y: 80, r: 30, continent: 0 },
    { id: 1, name: "Alberta", x: 140, y: 100, r: 28, continent: 0 },
    { id: 2, name: "Central America", x: 160, y: 200, r: 25, continent: 0 },
    { id: 3, name: "Eastern US", x: 220, y: 160, r: 30, continent: 0 },
    { id: 4, name: "Greenland", x: 280, y: 60, r: 28, continent: 0 },
    { id: 5, name: "NW Territory", x: 120, y: 60, r: 32, continent: 0 },
    { id: 6, name: "Ontario", x: 200, y: 100, r: 28, continent: 0 },
    { id: 7, name: "Quebec", x: 250, y: 120, r: 25, continent: 0 },
    { id: 8, name: "Western US", x: 160, y: 150, r: 28, continent: 0 },
    
    // South America (9-12)
    { id: 9, name: "Argentina", x: 220, y: 380, r: 25, continent: 1 },
    { id: 10, name: "Brazil", x: 280, y: 320, r: 32, continent: 1 },
    { id: 11, name: "Peru", x: 220, y: 300, r: 25, continent: 1 },
    { id: 12, name: "Venezuela", x: 240, y: 250, r: 25, continent: 1 },
    
    // Europe (13-19)
    { id: 13, name: "Great Britain", x: 440, y: 120, r: 22, continent: 2 },
    { id: 14, name: "Iceland", x: 420, y: 60, r: 20, continent: 2 },
    { id: 15, name: "Northern Europe", x: 480, y: 120, r: 25, continent: 2 },
    { id: 16, name: "Scandinavia", x: 490, y: 70, r: 22, continent: 2 },
    { id: 17, name: "Southern Europe", x: 480, y: 170, r: 25, continent: 2 },
    { id: 18, name: "Ukraine", x: 540, y: 130, r: 28, continent: 2 },
    { id: 19, name: "Western Europe", x: 440, y: 170, r: 22, continent: 2 },
    
    // Africa (20-25)
    { id: 20, name: "Congo", x: 480, y: 300, r: 28, continent: 3 },
    { id: 21, name: "East Africa", x: 540, y: 280, r: 25, continent: 3 },
    { id: 22, name: "Egypt", x: 520, y: 220, r: 22, continent: 3 },
    { id: 23, name: "Madagascar", x: 580, y: 380, r: 18, continent: 3 },
    { id: 24, name: "North Africa", x: 470, y: 230, r: 30, continent: 3 },
    { id: 25, name: "South Africa", x: 510, y: 380, r: 25, continent: 3 },
    
    // Asia (26-37)
    { id: 26, name: "Afghanistan", x: 600, y: 180, r: 22, continent: 4 },
    { id: 27, name: "China", x: 700, y: 180, r: 30, continent: 4 },
    { id: 28, name: "India", x: 640, y: 250, r: 25, continent: 4 },
    { id: 29, name: "Irkutsk", x: 780, y: 100, r: 25, continent: 4 },
    { id: 30, name: "Japan", x: 850, y: 170, r: 20, continent: 4 },
    { id: 31, name: "Kamchatka", x: 850, y: 70, r: 22, continent: 4 },
    { id: 32, name: "Middle East", x: 580, y: 200, r: 25, continent: 4 },
    { id: 33, name: "Mongolia", x: 750, y: 140, r: 25, continent: 4 },
    { id: 34, name: "Siam", x: 700, y: 280, r: 22, continent: 4 },
    { id: 35, name: "Siberia", x: 720, y: 80, r: 30, continent: 4 },
    { id: 36, name: "Ural", x: 620, y: 100, r: 22, continent: 4 },
    { id: 37, name: "Yakutsk", x: 820, y: 80, r: 25, continent: 4 },
    
    // Australia (38-41)
    { id: 38, name: "Eastern Australia", x: 820, y: 380, r: 25, continent: 5 },
    { id: 39, name: "Indonesia", x: 720, y: 350, r: 22, continent: 5 },
    { id: 40, name: "New Guinea", x: 780, y: 330, r: 20, continent: 5 },
    { id: 41, name: "Western Australia", x: 760, y: 400, r: 25, continent: 5 },
];

const CONTINENT_COLORS = [
    "#e74c3c", // North America - red
    "#27ae60", // South America - green
    "#3498db", // Europe - blue
    "#f39c12", // Africa - orange
    "#9b59b6", // Asia - purple
    "#1abc9c", // Australia - teal
];

const PLAYER_COLORS = [
    "#e74c3c", // Red
    "#3498db", // Blue
    "#27ae60", // Green
    "#f39c12", // Orange
    "#9b59b6", // Purple
    "#1abc9c", // Teal
];

const CONTINENT_BONUSES = [5, 2, 5, 3, 7, 2];

const CONTINENT_NAMES = ["Nordamerika", "Südamerika", "Europa", "Afrika", "Asien", "Australien"];
