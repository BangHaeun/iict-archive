let oldTable;
let newTable;
let nalSun;

let regions = [];
let years = [];

let animationStart;

const TOTAL_DURATION = 9000;
const CHANGE_VISUAL_SCALE = 10;

function preload() {
  nalSun = loadFont("Assets/Fonts/NalSun-Regular.ttf");

  oldTable = loadTable(
    "data/200812_201712_주민등록인구및세대현황_연간_UTF8.csv",
    "csv",
    "header"
  );

  newTable = loadTable(
    "data/201812_202512_주민등록인구및세대현황_연간_UTF8.csv",
    "csv",
    "header"
  );
}

function setup() {
  createCanvas(1100, 800);

  for (let y = 2008; y <= 2025; y++) {
    years.push(y);
  }

  buildPopulationData();
  setFruitPositions();

  textFont(nalSun);

  animationStart = millis();
}

function draw() {
  background(249, 247, 238);

  let totalProgress = constrain(
    (millis() - animationStart) / TOTAL_DURATION,
    0,
    1
  );

  let yearPosition =
    totalProgress * (years.length - 1);

  let yearIndex =
    floor(yearPosition);

  let nextIndex =
    min(yearIndex + 1, years.length - 1);

  let yearT =
    yearPosition - yearIndex;

  let displayedYear = lerp(
    years[yearIndex],
    years[nextIndex],
    yearT
  );

  drawBackgroundLeaves();

  let states = [];

  for (let region of regions) {
    states.push(
      getRegionState(
        region,
        yearIndex,
        nextIndex,
        yearT
      )
    );
  }

  drawMainStem();

  for (let state of states) {
    drawFruitBranch(state);
  }

  for (let state of states) {
    drawTomato(
      state.fruitX,
      state.fruitY,
      state.radius
    );
  }

  for (let state of states) {
    drawLabel(
      state.region,
      state.population,
      state.fruitX,
      state.fruitY,
      state.radius
    );
  }

  noStroke();
  fill(63, 40, 27);
  textAlign(CENTER, CENTER);
  textSize(52);

  text(
    floor(displayedYear),
    width / 2,
    48
  );
}

function buildPopulationData() {
  const regionNames = [
    "경기도",
    "서울특별시",
    "부산광역시",
    "경상남도",
    "인천광역시",
    "경상북도",
    "대구광역시",
    "충청남도",
    "전라남도",
    "전북"
  ];

  for (let name of regionNames) {
    regions.push({
      name: name,
      population: []
    });
  }

  for (let y = 2008; y <= 2017; y++) {
    let column =
      `${y}년_총인구수`;

    for (let region of regions) {
      region.population.push(
        findPopulation(
          oldTable,
          region.name,
          column
        )
      );
    }
  }

  for (let y = 2018; y <= 2025; y++) {
    let column =
      `${y}년_총인구수`;

    for (let region of regions) {
      region.population.push(
        findPopulation(
          newTable,
          region.name,
          column
        )
      );
    }
  }
}

function findPopulation(
  table,
  regionName,
  column
) {
  for (
    let r = 0;
    r < table.getRowCount();
    r++
  ) {
    let rawName =
      table.getString(
        r,
        "행정구역"
      );

    if (!rawName) {
      continue;
    }

    let name =
      rawName
        .split("(")[0]
        .trim();

    let match = false;

    if (regionName === "전북") {
      match =
        name === "전라북도" ||
        name === "전북특별자치도";
    } else {
      match =
        name === regionName;
    }

    if (!match) {
      continue;
    }

    let str =
      table.getString(
        r,
        column
      );

    if (
      !str ||
      str.trim() === ""
    ) {
      continue;
    }

    let value =
      Number(
        str.replaceAll(",", "")
      );

    if (!isNaN(value)) {
      return value;
    }
  }

  return 0;
}

function setFruitPositions() {
  const layout = {

    "서울특별시": {
      x: 455,
      y: 165,
      stemT: 0.21,
      side: -1,
      labelSide: -1
    },

    "부산광역시": {
      x: 900,
      y: 275,
      stemT: 0.31,
      side: 1,
      labelSide: 1
    },

    "경상남도": {
      x: 535,
      y: 300,
      stemT: 0.35,
      side: -1,
      labelSide: -1
    },

    "인천광역시": {
      x: 825,
      y: 390,
      stemT: 0.45,
      side: 1,
      labelSide: 1
    },
    
    "경기도": {
      x: 505,
      y: 430,
      stemT: 0.50,
      side: -1,
      labelSide: -1
    },

    "경상북도": {
      x: 745,
      y: 135,
      stemT: 0.16,
      side: 1,
      labelSide: 1
    },

    "대구광역시": {
      x: 790,
      y: 500,
      stemT: 0.59,
      side: 1,
      labelSide: 1
    },

    "충청남도": {
      x: 505,
      y: 555,
      stemT: 0.64,
      side: -1,
      labelSide: -1
    },

    "전라남도": {
      x: 775,
      y: 620,
      stemT: 0.72,
      side: 1,
      labelSide: 1
    },

    "전북": {
      x: 545,
      y: 675,
      stemT: 0.77,
      side: -1,
      labelSide: -1
    }
  };

  for (let region of regions) {
    Object.assign(
      region,
      layout[region.name]
    );
  }
}

function getPopulation(
  region,
  i1,
  i2,
  t
) {
  return lerp(
    region.population[i1],
    region.population[i2],
    t
  );
}

function getRadius(
  region,
  population
) {
  let basePopulation =
    region.population[0];

  let baseRadius =
    map(
      sqrt(basePopulation),
      sqrt(1500000),
      sqrt(14000000),
      27,
      73
    );

  baseRadius =
    constrain(
      baseRadius,
      24,
      75
    );

  let currentRadius =
    map(
      sqrt(population),
      sqrt(1500000),
      sqrt(14000000),
      27,
      73
    );

  currentRadius =
    constrain(
      currentRadius,
      24,
      75
    );

  let change =
    currentRadius -
    baseRadius;

  return constrain(
    baseRadius +
    change *
    CHANGE_VISUAL_SCALE,
    12,
    125
  );
}

function getMainStemPoint(t) {
  return {
    x: bezierPoint(
      850,
      770,
      680,
      700,
      t
    ),

    y: bezierPoint(
      70,
      220,
      550,
      760,
      t
    )
  };
}

function getRegionState(
  region,
  i1,
  i2,
  t
) {
  let population =
    getPopulation(
      region,
      i1,
      i2,
      t
    );

  let radius =
    getRadius(
      region,
      population
    );

  let anchor =
    getMainStemPoint(
      region.stemT
    );

  let basePopulation =
    region.population[0];

  let changeRatio =
    (
      population -
      basePopulation
    ) /
    basePopulation;

  let baseSag =
    map(
      sqrt(population),
      sqrt(1500000),
      sqrt(14000000),
      5,
      38
    );

  let dynamicSag =
    changeRatio * 580;

  let sag =
    constrain(
      baseSag +
      dynamicSag,
      -25,
      150
    );

  return {
    region: region,
    population: population,
    radius: radius,
    anchorX: anchor.x,
    anchorY: anchor.y,
    fruitX: region.x,
    fruitY:
      region.y +
      sag,
    sag: sag
  };
}

function drawMainStem() {
  drawFilledCurve(
    850,
    70,
    770,
    220,
    680,
    550,
    700,
    760,
    20,
    color(
      76,
      126,
      37
    )
  );
}

function drawFruitBranch(state) {
  let anchorX =
    state.anchorX;

  let anchorY =
    state.anchorY;

  let fruitX =
    state.fruitX;

  let fruitY =
    state.fruitY;

  let radius =
    state.radius;

  let dx =
    fruitX -
    anchorX;

  let dy =
    fruitY -
    anchorY;

  let distance =
    sqrt(
      dx * dx +
      dy * dy
    );

  if (distance === 0) {
    distance = 1;
  }

  let ux =
    dx / distance;

  let uy =
    dy / distance;

  let attachX =
    fruitX -
    ux *
    radius *
    0.72;

  let attachY =
    fruitY -
    uy *
    radius *
    0.72;

  let cp1X =
    anchorX +
    dx * 0.34;

  let cp1Y =
    anchorY +
    dy * 0.12;

  let cp2X =
    attachX -
    dx * 0.18;

  let cp2Y =
    attachY -
    state.sag * 0.45;

  let branchWidth =
    map(
      radius,
      12,
      125,
      7,
      14
    );

  drawFilledCurve(
    anchorX,
    anchorY,
    cp1X,
    cp1Y,
    cp2X,
    cp2Y,
    attachX,
    attachY,
    branchWidth,
    color(
      76,
      126,
      37
    )
  );
}

function drawFilledCurve(
  x0,
  y0,
  x1,
  y1,
  x2,
  y2,
  x3,
  y3,
  thickness,
  c
) {
  noStroke();
  fill(c);

  let left = [];
  let right = [];

  const steps = 28;

  for (
    let i = 0;
    i <= steps;
    i++
  ) {
    let t =
      i / steps;

    let x =
      bezierPoint(
        x0,
        x1,
        x2,
        x3,
        t
      );

    let y =
      bezierPoint(
        y0,
        y1,
        y2,
        y3,
        t
      );

    let tx =
      bezierTangent(
        x0,
        x1,
        x2,
        x3,
        t
      );

    let ty =
      bezierTangent(
        y0,
        y1,
        y2,
        y3,
        t
      );

    let len =
      sqrt(
        tx * tx +
        ty * ty
      );

    if (len === 0) {
      len = 1;
    }

    let nx =
      -ty / len;

    let ny =
      tx / len;

    let taper =
      lerp(
        1,
        0.58,
        t
      );

    let half =
      thickness *
      taper /
      2;

    left.push({
      x:
        x +
        nx *
        half,

      y:
        y +
        ny *
        half
    });

    right.push({
      x:
        x -
        nx *
        half,

      y:
        y -
        ny *
        half
    });
  }

  beginShape();

  for (let p of left) {
    vertex(
      p.x,
      p.y
    );
  }

  for (
    let i =
      right.length - 1;
    i >= 0;
    i--
  ) {
    vertex(
      right[i].x,
      right[i].y
    );
  }

  endShape(CLOSE);
}

function drawTomato(
  x,
  y,
  r
) {
  push();

  translate(
    x,
    y
  );

  noStroke();

  fill(
    156,
    35,
    35
  );

  ellipse(
    0,
    r * 0.08,
    r * 1.95,
    r * 1.85
  );

  fill(
    213,
    54,
    43
  );

  ellipse(
    -r * 0.08,
    -r * 0.08,
    r * 1.72,
    r * 1.55
  );

  fill(
    238,
    74,
    55,
    170
  );

  ellipse(
    -r * 0.22,
    -r * 0.18,
    r * 1.2,
    r * 1.02
  );

  fill(
    255,
    220,
    205,
    225
  );

  ellipse(
    -r * 0.34,
    -r * 0.34,
    r * 0.30,
    r * 0.21
  );

  fill(
    72,
    117,
    37
  );

  beginShape();

  vertex(
    0,
    -r * 0.68
  );

  vertex(
    -r * 0.17,
    -r * 0.92
  );

  vertex(
    -r * 0.13,
    -r * 0.62
  );

  vertex(
    -r * 0.42,
    -r * 0.75
  );

  vertex(
    -r * 0.19,
    -r * 0.52
  );

  vertex(
    -r * 0.48,
    -r * 0.47
  );

  vertex(
    -r * 0.12,
    -r * 0.40
  );

  vertex(
    0,
    -r * 0.20
  );

  vertex(
    r * 0.12,
    -r * 0.40
  );

  vertex(
    r * 0.47,
    -r * 0.48
  );

  vertex(
    r * 0.19,
    -r * 0.54
  );

  vertex(
    r * 0.42,
    -r * 0.76
  );

  vertex(
    r * 0.13,
    -r * 0.63
  );

  vertex(
    r * 0.16,
    -r * 0.92
  );

  endShape(CLOSE);

  pop();
}

function drawLabel(
  region,
  population,
  x,
  y,
  r
) {
  noStroke();

  fill(
    55,
    40,
    28
  );

  let labelX;

  if (
    region.labelSide < 0
  ) {
    labelX =
      x -
      r -
      20;

    textAlign(
      RIGHT,
      CENTER
    );
  } else {
    labelX =
      x +
      r +
      20;

    textAlign(
      LEFT,
      CENTER
    );
  }

  textSize(18);

  text(
    region.name,
    labelX,
    y - 10
  );

  textSize(13);

  text(
    floor(population)
      .toLocaleString() +
      "명",
    labelX,
    y + 15
  );
}

function drawBackgroundLeaves() {
  noStroke();

  fill(
    209,
    225,
    168,
    65
  );

  ellipse(
    130,
    130,
    300,
    240
  );

  ellipse(
    980,
    130,
    290,
    230
  );

  ellipse(
    125,
    660,
    300,
    260
  );

  ellipse(
    980,
    660,
    300,
    260
  );
}