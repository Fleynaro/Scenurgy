// Auto-classified source roles, UV stations and optical materials.
export default {
  "aviators": {
    "source": "d080fad345d6d2a5b4635e06dbfe98d25fcb20c8bb71ef849bc12ce3f8bf8483",
    "selector": "aviators",
    "frame": "Aviators frame",
    "lenses": "Aviators lenses",
    "placement": {
      "rim.left": {
        "sides": 6,
        "stations": 49,
        "radiusUm": 850
      },
      "rim.right": {
        "sides": 6,
        "stations": 49,
        "radiusUm": 850
      },
      "temple.left": {
        "sides": 6,
        "stations": 4,
        "radiusUm": 1000,
        "hinge": 0,
        "rest": 2,
        "end": 3
      },
      "temple.right": {
        "sides": 6,
        "stations": 4,
        "radiusUm": 1000,
        "hinge": 0,
        "rest": 2,
        "end": 3
      },
      "bridge": {
        "sides": 6,
        "stations": 3,
        "radiusUm": 1020,
        "nose": 1
      },
      "top.bar": {
        "sides": 6,
        "stations": 3,
        "radiusUm": 850,
        "nose": 1
      }
    },
    "finish": [
      {
        "name": "Aviators frame",
        "color": "#d8b25a",
        "roughness": 0.25,
        "metalness": 0.85,
        "opacity": 1
      },
      {
        "name": "Aviators lenses",
        "color": "#3b2a1c",
        "roughness": 0.04,
        "metalness": 0.3,
        "opacity": 0.88
      }
    ]
  },
  "sunglasses": {
    "source": "a33e4251f40afe963939d72460187bded5e4b8be5203e328f0b5d7d4b1281ae0",
    "selector": "sunglasses",
    "frame": "Sunglasses frame",
    "lenses": "Sunglasses lenses",
    "placement": {
      "rim.left": {
        "sides": 6,
        "stations": 41,
        "radiusUm": 1600,
        "phaseTransport": true
      },
      "rim.right": {
        "sides": 6,
        "stations": 41,
        "radiusUm": 1600,
        "phaseTransport": true
      },
      "temple.left": {
        "sides": 6,
        "stations": 4,
        "radiusUm": 1800,
        "hinge": 0,
        "rest": 2,
        "end": 3
      },
      "temple.right": {
        "sides": 6,
        "stations": 4,
        "radiusUm": 1800,
        "hinge": 0,
        "rest": 2,
        "end": 3
      },
      "bridge": {
        "sides": 6,
        "stations": 3,
        "radiusUm": 1500,
        "nose": 1
      }
    },
    "finish": [
      {
        "name": "Sunglasses frame",
        "color": "#c9963a",
        "roughness": 0.25,
        "metalness": 0.85,
        "opacity": 1
      },
      {
        "name": "Sunglasses lenses",
        "color": "#1a1410",
        "roughness": 0.04,
        "metalness": 0.3,
        "opacity": 0.88
      }
    ]
  },
  "sunglasses_sleek": {
    "source": "c9364e640cfad55719933fa64430b662946a37fdfd485e40e6ca1b813a6d5cab",
    "selector": "sunglasses_sleek",
    "frame": "Sleek sunglasses frame",
    "lenses": "Sleek sunglasses lenses",
    "placement": {
      "rim.left": {
        "sides": 6,
        "stations": 49,
        "radiusUm": 2200
      },
      "rim.right": {
        "sides": 6,
        "stations": 49,
        "radiusUm": 2200,
        "phaseTransport": true
      },
      "temple.left": {
        "sides": 6,
        "stations": 4,
        "radiusUm": 1600,
        "hinge": 0,
        "rest": 2,
        "end": 3
      },
      "temple.right": {
        "sides": 6,
        "stations": 4,
        "radiusUm": 1600,
        "hinge": 0,
        "rest": 2,
        "end": 3
      },
      "bridge": {
        "sides": 6,
        "stations": 3,
        "radiusUm": 1500,
        "nose": 1
      }
    },
    "finish": [
      {
        "name": "Sleek sunglasses frame",
        "color": "#141414",
        "roughness": 0.12,
        "metalness": 0,
        "opacity": 1
      },
      {
        "name": "Sleek sunglasses lenses",
        "color": "#17110e",
        "roughness": 0.04,
        "metalness": 0.3,
        "opacity": 0.96
      }
    ]
  }
} as const;
