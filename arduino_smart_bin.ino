/*
 * EcoSort AI — Automated 3-Bin Smart Dustbin Controller
 * Compatible with Arduino Uno / Nano / Mega / ESP32
 *
 * Receives commands over USB Serial (9600 bps) from the EcoSort AI website:
 *   - "BIO\n"    -> Moves collector chute to Biodegradable Bin & opens lid
 *   - "NONBIO\n" -> Moves collector chute to Non-Biodegradable Bin & opens lid
 *   - "METAL\n"  -> Moves collector chute to Metal Bin & opens lid
 *
 * Hardware Wiring (example):
 *   - Chute / Diverter Servo : Pin 9  (0 deg = BIO, 90 deg = NONBIO, 180 deg = METAL)
 *   - Drop Flap / Trapdoor   : Pin 10 (0 deg = Closed, 90 deg = Drop Waste)
 *   - Optional Status LEDs   : Pins 4 (Bio), 5 (Non-Bio), 6 (Metal)
 *   - Optional Inductive Metal Sensor : Pin 2 (LOW/HIGH override if metal touches sensor)
 */

#include <Servo.h>

Servo chuteServo;
Servo trapdoorServo;

const int CHUTE_PIN = 9;
const int TRAPDOOR_PIN = 10;

const int LED_BIO = 4;
const int LED_NONBIO = 5;
const int LED_METAL = 6;
const int METAL_SENSOR_PIN = 2; // Optional inductive proximity sensor

// Adjust angles to match your physical bin alignment
const int ANGLE_HOME = 90;
const int ANGLE_BIO = 25;
const int ANGLE_NONBIO = 90;
const int ANGLE_METAL = 155;

const int TRAP_CLOSED = 0;
const int TRAP_OPEN = 95;

String inputBuffer = "";

void setup() {
  Serial.begin(9600);

  chuteServo.attach(CHUTE_PIN);
  trapdoorServo.attach(TRAPDOOR_PIN);

  pinMode(LED_BIO, OUTPUT);
  pinMode(LED_NONBIO, OUTPUT);
  pinMode(LED_METAL, OUTPUT);
  pinMode(METAL_SENSOR_PIN, INPUT);

  chuteServo.write(ANGLE_HOME);
  trapdoorServo.write(TRAP_CLOSED);
  clearLeds();

  Serial.println("READY:ECOSORT_3BIN_HARDWARE");
}

void loop() {
  // 1. Listen for classification commands from the EcoSort AI website
  while (Serial.available() > 0) {
    char c = (char)Serial.read();
    if (c == '\n' || c == '\r') {
      inputBuffer.trim();
      if (inputBuffer.length() > 0) {
        handleCommand(inputBuffer);
        inputBuffer = "";
      }
    } else {
      inputBuffer += c;
    }
  }
}

void handleCommand(String cmd) {
  cmd.toUpperCase();

  if (cmd == "BIO") {
    routeWaste(ANGLE_BIO, LED_BIO, "BIO");
  } else if (cmd == "NONBIO") {
    routeWaste(ANGLE_NONBIO, LED_NONBIO, "NONBIO");
  } else if (cmd == "METAL") {
    routeWaste(ANGLE_METAL, LED_METAL, "METAL");
  } else {
    Serial.println("ERR:UNKNOWN_CMD:" + cmd);
  }
}

void routeWaste(int chuteAngle, int activeLed, String label) {
  clearLeds();
  digitalWrite(activeLed, HIGH);

  // Step 1: Rotate collector chute to target dustbin
  chuteServo.write(chuteAngle);
  delay(650);

  // Step 2: Open trapdoor / collector flap to drop waste into bin
  trapdoorServo.write(TRAP_OPEN);
  delay(1100);

  // Step 3: Close trapdoor and return chute to center
  trapdoorServo.write(TRAP_CLOSED);
  delay(450);
  chuteServo.write(ANGLE_HOME);

  digitalWrite(activeLed, LOW);
  Serial.println("ACK:" + label + ":SORTED");
}

void clearLeds() {
  digitalWrite(LED_BIO, LOW);
  digitalWrite(LED_NONBIO, LOW);
  digitalWrite(LED_METAL, LOW);
}
