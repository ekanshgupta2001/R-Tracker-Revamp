// ── R-Tracker Curriculum — Interactive Lesson System ─────────────────────────
// Defines structured lesson content per phase and renders it interactively.
// Exposes: window.PHASE_LESSONS, window.renderLessons(), window.getLessonProgress()

(function () {
  'use strict';

  /* ══════════════════════════════════════════════════════════════════════════
     PHASE 1 LESSON CONTENT — "Make It Move"
     ══════════════════════════════════════════════════════════════════════ */
  var PHASE_1_LESSONS = [
    {
      id: 'ftc-ecosystem',
      title: 'The FTC Ecosystem',
      learn: 'Before you write a single line of code, you need to understand what you\'re talking to. The <strong>Control Hub</strong> is the robot\'s brain — your code lives there. The <strong>Driver Station</strong> (a phone or tablet with gamepads) connects to the Control Hub\'s own Wi-Fi network (the Control Hub is a wireless access point) and sends commands over it; teams that use an Android phone as the Robot Controller connect the two phones with Wi-Fi Direct instead. When you press "Init" then "Start" on the Driver Station, you\'re telling the Control Hub: "Go!"<br><br>Every FTC match has two phases: <strong>Autonomous</strong> (30 seconds, robot runs entirely on pre-written code, no gamepads) and <strong>TeleOp</strong> (2 minutes, drivers control the robot with gamepads). Your code handles both.',
      check: {
        question: 'During the Autonomous period, how is the robot controlled?',
        type: 'multiple_choice',
        options: [
          { text: 'Drivers use gamepads to control it', correct: false, explanation: 'That\'s TeleOp. During Autonomous, gamepads are not allowed.' },
          { text: 'It runs pre-written code with zero driver input', correct: true, explanation: 'Correct! The robot acts completely on its own for 30 seconds using code you wrote in advance.' },
          { text: 'A coach sends wireless commands from the sideline', correct: false, explanation: 'Nobody controls the robot during Autonomous — that\'s what makes it autonomous.' },
          { text: 'It replays a recording of driver inputs', correct: false, explanation: 'While that\'s a creative idea, the robot runs actual code logic, not recordings.' }
        ]
      },
      mentorTip: 'In the early days of FTC, robots used Lego bricks and long tether cables. Now we have high-speed wireless control. It\'s like going from a rotary phone to a smartphone.'
    },
    {
      id: 'hardware-map',
      title: 'The Hardware Map',
      learn: 'The Hardware Map is the robot\'s contact list. Every motor, servo, and sensor plugged into the Control Hub gets a <strong>name</strong> in the configuration. In your code, you use that exact name to "look up" the device — if the name doesn\'t match exactly (even capitalization matters!), the robot will crash.<br><br>You also have to tell the Hub what <strong>type</strong> of device is plugged into each port using a dropdown menu. If you tell it a motor port has a servo, the code will try to speak the wrong "language" and nothing will happen.',
      code: {
        language: 'java',
        snippet: `// Declare the hardware variable
DcMotor leftDrive;

// In your init, link it to the physical device by name
leftDrive = hardwareMap.get(DcMotor.class, "left_drive");

// Now leftDrive IS the physical motor.
// Anything you do to this variable happens to the real motor.`
      },
      check: {
        question: 'Your code says hardwareMap.get(DcMotor.class, "left_drive") but in the Driver Station config you named it "Left_Drive". What happens?',
        type: 'multiple_choice',
        options: [
          { text: 'It works fine — Java ignores capitalization', correct: false, explanation: 'Java is case-sensitive. "left_drive" and "Left_Drive" are completely different names.' },
          { text: 'The robot crashes with a NullPointerException', correct: true, explanation: 'Correct! The Hardware Map can\'t find "left_drive" because the config has "Left_Drive". This is the #1 cause of "my code isn\'t working" in FTC.' },
          { text: 'The motor runs at half speed', correct: false, explanation: 'A name mismatch doesn\'t reduce speed — it crashes the whole program.' },
          { text: 'The code auto-corrects the name', correct: false, explanation: 'There is no auto-correct. The name must match exactly, character for character.' }
        ]
      },
      mentorTip: '90% of "My code isn\'t working!" moments in FTC are actually just a typo in the Hardware Map. It\'s the "Is it plugged in?" of the programming world.'
    },
    {
      id: 'opmode-types',
      title: 'LinearOpMode vs Iterative OpMode',
      learn: 'There are two ways to structure your robot code:<br><br><strong>LinearOpMode</strong> runs top-to-bottom like a recipe. It waits for Start, then executes your instructions in order. Great for Autonomous because you can say "drive forward, then turn, then stop." The downside: if you use <code>sleep()</code>, the robot is deaf to everything else during that wait.<br><br><strong>Iterative OpMode</strong> runs a loop function 50 times per second. It constantly checks inputs and reacts. Perfect for TeleOp because it can read gamepads every cycle. The downside: you can NEVER use <code>sleep()</code> here — it would freeze the robot\'s brain for the entire duration.',
      check: {
        question: 'Why is sleep() dangerous in an Iterative OpMode?',
        type: 'multiple_choice',
        options: [
          { text: 'It uses too much battery power', correct: false, explanation: 'sleep() doesn\'t affect battery. The problem is about control flow.' },
          { text: 'It blocks the loop, freezing ALL robot control for the duration', correct: true, explanation: 'Correct! The loop runs 50 times per second. If you sleep(2000), the robot can\'t read gamepads, check sensors, or respond to Stop for 2 full seconds. That\'s dangerous.' },
          { text: 'It makes the code harder to read', correct: false, explanation: 'Readability isn\'t the issue — the problem is functional. The robot literally cannot respond to anything during a sleep().' },
          { text: 'It only works on Android, not the Control Hub', correct: false, explanation: 'sleep() works everywhere — the problem is that it blocks the entire loop iteration.' }
        ]
      },
      mentorTip: 'Using sleep() in an Iterative OpMode is like trying to pause a live TV broadcast by yelling at the screen — it doesn\'t work, and everyone around you gets confused.'
    },
    {
      id: 'motor-power',
      title: 'Motor Power: The -1.0 to 1.0 Range',
      learn: 'In FTC, you don\'t tell motors "drive at 5 mph." You set a <strong>power level</strong> between <strong>-1.0</strong> and <strong>1.0</strong>. Think of it as a percentage of voltage sent to the motor:<br><br>&bull; <code>1.0</code> = full speed forward (100%)<br>&bull; <code>0.5</code> = half speed forward<br>&bull; <code>0.0</code> = stop<br>&bull; <code>-1.0</code> = full speed backward<br><br>Important physics note: <code>0.1</code> power often won\'t move the robot at all. Friction in the gears and weight on the wheels means you typically need at least <code>0.2</code> to overcome "stiction" (static friction).',
      code: {
        language: 'java',
        snippet: `// Full speed forward
leftDrive.setPower(1.0);

// Half speed backward
leftDrive.setPower(-0.5);

// Stop the motor
leftDrive.setPower(0.0);`
      },
      check: {
        question: 'You call leftDrive.setPower(0.1) but the robot doesn\'t move. Why?',
        type: 'multiple_choice',
        options: [
          { text: 'The motor is broken', correct: false, explanation: 'The motor is fine — 0.1 is just not enough power to overcome friction.' },
          { text: '0.1 is below the static friction threshold — not enough force to start moving', correct: true, explanation: 'Correct! The gears and wheels have friction. You usually need at least 0.2-0.3 power to get the robot to actually start moving.' },
          { text: 'setPower only accepts integers, not decimals', correct: false, explanation: 'setPower accepts doubles (decimals). The range is -1.0 to 1.0.' },
          { text: 'You need to call motor.start() first', correct: false, explanation: 'There is no start() method. setPower() directly controls the motor.' }
        ]
      }
    },
    {
      id: 'first-opmode',
      title: 'Your First OpMode',
      learn: 'Let\'s look at the complete structure of a basic LinearOpMode. Every FTC program follows this skeleton: <strong>declare hardware</strong> at the top, <strong>initialize</strong> it inside <code>runOpMode()</code> by linking to the Hardware Map, <strong>wait for Start</strong>, then run your <strong>control loop</strong>. The <code>while(opModeIsActive())</code> loop keeps running until the driver presses Stop.',
      code: {
        language: 'java',
        snippet: `@TeleOp(name = "MyFirstTeleOp")
public class MyFirstTeleOp extends LinearOpMode {
    DcMotor leftDrive; // 1. Declare

    @Override
    public void runOpMode() {
        // 2. Initialize from Hardware Map
        leftDrive = hardwareMap.get(DcMotor.class, "left_drive");

        waitForStart(); // 3. Wait for driver to press START

        while (opModeIsActive()) { // 4. Control loop
            leftDrive.setPower(0.5); // Runs at 50% until STOP
        }
    }
}`
      },
      check: {
        question: 'What does waitForStart() do?',
        type: 'multiple_choice',
        options: [
          { text: 'Starts the motors automatically', correct: false, explanation: 'waitForStart() doesn\'t start anything — it pauses your code until the driver presses Start.' },
          { text: 'Pauses the program until the driver presses START on the Driver Station', correct: true, explanation: 'Correct! Everything before waitForStart() is initialization. Everything after it runs during the match.' },
          { text: 'Waits 30 seconds for Autonomous to finish', correct: false, explanation: 'waitForStart() waits for the human to press Start, not for a timer.' },
          { text: 'Connects to the Wi-Fi network', correct: false, explanation: 'Wi-Fi is already connected before your code runs. waitForStart() is about match timing.' }
        ]
      }
    },
    {
      id: 'gamepad-y-axis',
      title: 'The Gamepad & Y-Axis Inversion',
      learn: 'This is the <strong>#1 bug on every first-year FTC team</strong>. The gamepad joystick Y-axis is <strong>inverted</strong>: pushing the stick <strong>UP</strong> returns <strong>-1.0</strong>, and pushing it <strong>DOWN</strong> returns <strong>+1.0</strong>. This means if you directly use <code>gamepad1.left_stick_y</code> as motor power, your robot drives <strong>backward</strong> when you push forward.<br><br>The fix is simple: negate it. <code>-gamepad1.left_stick_y</code> flips the value so UP = positive = forward.',
      code: {
        language: 'java',
        snippet: `// WRONG — robot drives backward when stick pushed forward
double drive = gamepad1.left_stick_y;

// CORRECT — negate to fix the inversion
double drive = -gamepad1.left_stick_y;

// Now: stick UP → -1.0 → negated → +1.0 → forward!`
      },
      check: {
        question: 'A student writes: double power = gamepad1.left_stick_y; and pushes the joystick UP. What does the robot do?',
        type: 'multiple_choice',
        options: [
          { text: 'Drives forward at full speed', correct: false, explanation: 'Pushing UP gives -1.0. Without negation, the motor gets -1.0 which is BACKWARD.' },
          { text: 'Drives backward at full speed', correct: true, explanation: 'Correct! UP returns -1.0. The motor receives -1.0 = full backward. This is why you MUST negate the Y-axis.' },
          { text: 'Doesn\'t move at all', correct: false, explanation: 'The motor does receive power (-1.0), so it definitely moves — just in the wrong direction.' },
          { text: 'Turns left', correct: false, explanation: 'A single motor with left_stick_y doesn\'t cause turning — it drives forward or backward.' }
        ]
      },
      mentorTip: 'If you ever see a robot zoom backward off the field at competition, there\'s a 99% chance someone forgot the negative sign. It happens to the best of us.'
    },
    {
      id: 'gamepad-buttons',
      title: 'Buttons, Triggers, and Mechanisms',
      learn: 'Joysticks give you <strong>float values</strong> (-1.0 to 1.0) for smooth control. Buttons give you <strong>booleans</strong> (true/false) for on/off actions. Triggers give you <strong>floats</strong> (0.0 to 1.0) for variable pressure.<br><br>Common pattern: use joysticks for driving, buttons for mechanisms (claw open/close, preset positions), and triggers for variable-speed intake or turbo mode. The second gamepad (<code>gamepad2</code>) is typically used by a co-driver who controls mechanisms while the main driver focuses on driving.',
      code: {
        language: 'java',
        snippet: `// Joystick — smooth driving
double drive = -gamepad1.left_stick_y;
double turn = gamepad1.right_stick_x;

// Button — toggle mechanism
if (gamepad1.a) {
    clawServo.setPosition(1.0); // Open
} else if (gamepad1.b) {
    clawServo.setPosition(0.0); // Close
}

// Trigger — variable speed intake
intakeMotor.setPower(gamepad2.right_trigger);`
      },
      check: {
        question: 'What data type does gamepad1.left_trigger return?',
        type: 'multiple_choice',
        options: [
          { text: 'boolean (true/false)', correct: false, explanation: 'Buttons are boolean, but triggers are pressure-sensitive — they return a range of values.' },
          { text: 'int (0 or 1)', correct: false, explanation: 'Triggers aren\'t simple on/off. They detect how hard you\'re pressing.' },
          { text: 'float (0.0 to 1.0)', correct: true, explanation: 'Correct! Triggers return 0.0 (not pressed) to 1.0 (fully pressed). This lets you control speed based on how hard you squeeze.' },
          { text: 'String ("pressed" or "released")', correct: false, explanation: 'Gamepad inputs are always numeric or boolean, never Strings.' }
        ]
      }
    },
    {
      id: 'telemetry-debugging',
      title: 'Telemetry & Debugging',
      learn: 'When your robot is on the field, you can\'t plug in a monitor. Instead, use <strong>Telemetry</strong> to send text messages from the robot to the Driver Station screen. Call <code>telemetry.addData("Label", value)</code> for each piece of info, then <code>telemetry.update()</code> to actually send it.<br><br><strong>Critical:</strong> If you forget <code>telemetry.update()</code>, nothing appears on screen. It\'s like typing a text message but never hitting Send. Always put telemetry.update() at the END of your loop, after all your addData calls.',
      code: {
        language: 'java',
        snippet: `// Add data you want to see
telemetry.addData("Left Power", leftDrive.getPower());
telemetry.addData("Right Power", rightDrive.getPower());
telemetry.addData("Claw", clawServo.getPosition());

// SEND to the Driver Station screen — don't forget this!
telemetry.update();`
      },
      check: {
        question: 'You added three telemetry.addData() calls in your loop but nothing shows on the Driver Station. What did you forget?',
        type: 'multiple_choice',
        options: [
          { text: 'telemetry.send()', correct: false, explanation: 'The method is called update(), not send().' },
          { text: 'telemetry.update()', correct: true, explanation: 'Correct! addData() queues the information, but update() is what actually pushes it to the screen. Always call it once at the end of your loop.' },
          { text: 'telemetry.display()', correct: false, explanation: 'There is no display() method. The correct call is telemetry.update().' },
          { text: 'telemetry.refresh()', correct: false, explanation: 'The method is update(), not refresh(). Easy to mix up, but now you\'ll remember!' }
        ]
      },
      mentorTip: 'If you forget telemetry.update(), you\'ve basically typed out a whole text message but forgot to hit Send. Your future self will thank you for always putting it at the bottom of the loop.'
    }
  ];

  /* ══════════════════════════════════════════════════════════════════════════
     PHASE 2 LESSON CONTENT — "Make It Structured"
     ══════════════════════════════════════════════════════════════════════ */
  var PHASE_2_LESSONS = [
    {
      id: 'why-structure',
      title: 'Why Structure Matters',
      learn: 'In Phase 1, all your code lived in one file. That works when you\'re just spinning wheels. But imagine your robot now has a drivetrain, an intake, a shooter, and a lift — all in one 2,000-line file. If you fix a bug in the intake, you accidentally break the wheels. Programmers call this <strong>spaghetti code</strong>.<br><br>Good architecture is like organizing a giant bucket of Lego bricks into sorted bins. It makes code <strong>maintainable</strong> (finding bugs is 10x faster) and <strong>collaborative</strong> (one student programs the arm while another programs the wheels, without overwriting each other\'s work).',
      check: {
        question: 'Why is putting all robot code in one giant file a problem?',
        type: 'multiple_choice',
        options: [
          { text: 'It makes the code run slower on the Control Hub', correct: false, explanation: 'File size doesn\'t affect runtime speed. The problem is about organization and maintainability.' },
          { text: 'Fixing one mechanism can accidentally break another, and multiple students can\'t work simultaneously', correct: true, explanation: 'Correct! When everything is tangled together, changes in one area ripple unpredictably into others. And two students editing the same giant file will overwrite each other\'s work.' },
          { text: 'The FTC SDK has a file size limit', correct: false, explanation: 'There\'s no file size limit. The problem is purely about code organization.' },
          { text: 'Android Studio can\'t compile files over 500 lines', correct: false, explanation: 'Android Studio can handle any file size. The issue is human maintainability, not compiler limits.' }
        ]
      },
      mentorTip: 'Think of it like a restaurant kitchen. You don\'t have one chef cooking the steak, chopping the salad, baking the cake, and washing the dishes simultaneously. You divide into stations: Grill, Salad, Bakery. Each station is a subsystem.'
    },
    {
      id: 'subsystems-intro',
      title: 'What Is a Subsystem?',
      learn: 'A <strong>Subsystem</strong> is a separate Java class that controls one specific part of your robot. Instead of one giant blob, your robot becomes a team of specialists. Each subsystem contains three things:<br><br>1. <strong>Hardware variables</strong> — the motors, servos, and sensors that belong only to this mechanism<br>2. <strong>Initialization</strong> — the code that maps these to the Hardware Map<br>3. <strong>Action methods</strong> — commands that make the mechanism do things (e.g., <code>spinForward()</code>, <code>stop()</code>)<br><br>The main OpMode just calls simple commands like <code>spindexer.intake()</code>, and the subsystem handles all the motor logic behind the scenes.',
      code: {
        language: 'java',
        snippet: `public class Drivetrain {
    // Hardware belongs to this subsystem
    private DcMotor leftMotor;
    private DcMotor rightMotor;

    // Init links to Hardware Map
    public Drivetrain(HardwareMap hwMap) {
        leftMotor = hwMap.get(DcMotor.class, "left_drive");
        rightMotor = hwMap.get(DcMotor.class, "right_drive");
    }

    // Action methods — the only way to control this subsystem
    public void drive(double forward, double turn) {
        leftMotor.setPower(forward + turn);
        rightMotor.setPower(forward - turn);
    }
}`
      },
      check: {
        question: 'What three things should every subsystem class contain?',
        type: 'multiple_choice',
        options: [
          { text: 'Gamepad reading, motor control, and telemetry', correct: false, explanation: 'Subsystems should NEVER read gamepads directly. That\'s the OpMode\'s job.' },
          { text: 'Hardware variables, initialization, and action methods', correct: true, explanation: 'Correct! Hardware (private motors/servos), init (hardwareMap linking), and public methods (commands like drive(), stop()).' },
          { text: 'Comments, imports, and a main() method', correct: false, explanation: 'FTC classes don\'t have main() methods. Subsystems are about hardware control structure.' },
          { text: 'Autonomous, TeleOp, and configuration files', correct: false, explanation: 'Those are different parts of your project, not components of a single subsystem class.' }
        ]
      }
    },
    {
      id: 'hardware-isolation',
      title: 'The Golden Rule: Hardware Isolation',
      learn: 'Here is the most important rule of Phase 2: <strong>A subsystem should NEVER know that a gamepad exists.</strong><br><br>Why? Because you want to use the exact same subsystem code in both TeleOp and Autonomous. If you put <code>gamepad1.a</code> inside your Spindexer class, it crashes during Autonomous because there are no gamepads!<br><br>Instead, use a <strong>chain of command</strong>:<br>1. The <strong>OpMode</strong> reads the gamepad: "The driver pressed A"<br>2. The <strong>OpMode</strong> gives a generic order: "Hey Spindexer, turn on"<br>3. The <strong>Subsystem</strong> handles the hardware: "Setting spinMotor power to 0.8"',
      check: {
        question: 'Why should you NEVER put gamepad1.a inside a subsystem class?',
        type: 'multiple_choice',
        options: [
          { text: 'It makes the code too long', correct: false, explanation: 'Length isn\'t the issue. The problem is about reusability across match phases.' },
          { text: 'The subsystem will crash during Autonomous because gamepads don\'t exist in that phase', correct: true, explanation: 'Correct! Autonomous has no gamepads. If your subsystem references gamepad1, it throws a NullPointerException. Keep gamepad reading in the OpMode, keep hardware control in the subsystem.' },
          { text: 'Gamepads can only be read once per loop', correct: false, explanation: 'You can read gamepads as many times as you want. The issue is about subsystem portability.' },
          { text: 'Android Studio doesn\'t allow it', correct: false, explanation: 'The compiler won\'t stop you — the crash happens at runtime during an Autonomous match. That\'s worse.' }
        ]
      },
      mentorTip: 'If you find yourself typing "gamepad" inside a subsystem file, stop immediately. That\'s a code smell. The subsystem should only receive commands through its public methods, never read inputs directly.'
    },
    {
      id: 'encapsulation',
      title: 'Encapsulation: The Black Box Rule',
      learn: 'Encapsulation means <strong>hiding the messy details</strong>. Think about driving a car — you press the gas pedal, you don\'t manually inject fuel into cylinders. The engine is a "black box" with a clean interface.<br><br>In Java, we use two keywords:<br>&bull; <code>private</code> — only code inside THIS file can touch it<br>&bull; <code>public</code> — anyone can use it<br><br><strong>The rule:</strong> Hardware variables (motors, servos) are always <code>private</code>. Action methods are <code>public</code>. This way, the OpMode can\'t accidentally send a dangerous power level to a motor — it MUST use your safe methods.',
      code: {
        language: 'java',
        snippet: `public class Spindexer {
    // HIDDEN — OpMode cannot touch this directly
    private DcMotor spinMotor;

    public Spindexer(HardwareMap hwMap) {
        spinMotor = hwMap.get(DcMotor.class, "spin_motor");
    }

    // EXPOSED — the safe "gas pedal" the OpMode uses
    public void spinForward() {
        spinMotor.setPower(0.8);
    }

    public void stop() {
        spinMotor.setPower(0.0);
    }
}`
      },
      check: {
        question: 'What happens if a student writes myRobot.armMotor.setPower(1.0) and the arm motor is declared as private?',
        type: 'multiple_choice',
        options: [
          { text: 'It works normally', correct: false, explanation: 'Private means the motor can\'t be accessed from outside the class.' },
          { text: 'Android Studio shows a red error and refuses to compile', correct: true, explanation: 'Correct! The compiler blocks access to private fields from outside the class. The student is forced to use the public methods you designed, which can include safety checks.' },
          { text: 'The motor runs at half speed', correct: false, explanation: 'Private doesn\'t affect speed — it prevents access entirely.' },
          { text: 'It works but prints a warning', correct: false, explanation: 'Private access is not a warning — it\'s a hard compilation error. The code won\'t build at all.' }
        ]
      },
      mentorTip: 'Imagine the arm can only safely move 90 degrees. If the motor is public, someone can hold a button and snap the arm. If it\'s private, they MUST use your moveUp() method — which secretly checks the encoder and stops at 90 degrees.'
    },
    {
      id: 'enums',
      title: 'Enums: No More Magic Numbers',
      learn: 'Tracking what a mechanism is doing with an integer like <code>int mode = 3</code> is terrible — nobody knows what 3 means. Using a string like <code>"intake"</code> is better but dangerous — a typo like <code>"intak"</code> silently fails at competition.<br><br>An <strong>Enum</strong> is a custom type where YOU define the exact allowed options. If you typo it, Android Studio immediately underlines it in red and refuses to compile. It\'s like creating a dropdown menu for your code.',
      code: {
        language: 'java',
        snippet: `// Define the allowed states
public enum SpindexerState {
    IDLE,
    INTAKE,
    INDEXING,
    OUTTAKE
}

// Use it — typos are caught at compile time!
SpindexerState currentState = SpindexerState.IDLE;

// This would cause a red error:
// SpindexerState currentState = SpindexerState.INTAK;  // COMPILE ERROR`
      },
      check: {
        question: 'What advantage does an enum have over using a String like "intake" to track state?',
        type: 'multiple_choice',
        options: [
          { text: 'Enums use less memory', correct: false, explanation: 'Memory isn\'t the real benefit. The advantage is about catching errors early.' },
          { text: 'Enums are faster at runtime', correct: false, explanation: 'Speed difference is negligible. The real power is compile-time safety.' },
          { text: 'Typos in enum names are caught by the compiler before the code ever runs', correct: true, explanation: 'Correct! If you type SpindexerState.INTAK, Android Studio immediately flags it. With a String, "intak" compiles fine but silently fails during a match.' },
          { text: 'Enums can store more characters than Strings', correct: false, explanation: 'Strings can store unlimited text. Enums are about restricting options to a safe, defined set.' }
        ]
      }
    },
    {
      id: 'state-machines',
      title: 'State Machines: The Robot\'s Brain',
      learn: 'A <strong>State Machine</strong> lets your robot track what it\'s doing right now and transition logically to the next action. Think of a washing machine: FILL &rarr; WASH &rarr; RINSE &rarr; SPIN &rarr; OFF. It can\'t jump from OFF to SPIN.<br><br>In FTC, state machines solve the <strong>"no sleep" problem</strong>. Want the spindexer to spin forward for 2 seconds then reverse? With <code>sleep()</code>, your drivetrain freezes for 2 seconds. With a state machine, the spindexer just checks its enum every loop cycle: "Am I in INTAKE? Keep motor at 0.8." It never blocks anything.',
      code: {
        language: 'java',
        snippet: `public void update() {
    switch (currentState) {
        case IDLE:
            spinMotor.setPower(0.0);
            break;
        case INTAKE:
            spinMotor.setPower(0.8);
            break;
        case INDEXING:
            spinMotor.setPower(0.3);
            break;
        case OUTTAKE:
            spinMotor.setPower(-1.0);
            break;
    }
}`
      },
      check: {
        question: 'Why is a state machine better than using sleep(2000) to run a motor for 2 seconds?',
        type: 'multiple_choice',
        options: [
          { text: 'sleep() uses more battery', correct: false, explanation: 'Battery usage isn\'t the issue. The problem is about control flow.' },
          { text: 'State machines are easier to type', correct: false, explanation: 'They actually require more code. The benefit is functional, not syntactic.' },
          { text: 'sleep() blocks the ENTIRE loop — drivetrain, sensors, everything freezes for the duration', correct: true, explanation: 'Correct! During sleep(2000), the robot can\'t read gamepads, check sensors, or respond to Stop. A state machine checks state 50 times per second without ever blocking.' },
          { text: 'sleep() only works in Autonomous', correct: false, explanation: 'sleep() technically works anywhere, but it\'s dangerous in TeleOp because it freezes all controls.' }
        ]
      },
      mentorTip: 'The loop runs 50 times per second. Each cycle, the state machine just asks: "What state am I in? Do that thing." It\'s like a chef who checks their recipe card every few seconds instead of staring at the oven for 10 minutes straight.'
    },
    {
      id: 'robot-class',
      title: 'The Robot Class: Master Container',
      learn: 'If you have 5 subsystems, do you write setup code for all 5 in every TeleOp and Autonomous file? No! Create one <strong>Robot class</strong> that holds and initializes everything.<br><br>Think of it this way: subsystems are the kitchen stations (Grill, Salad, Bakery). The Robot class is the actual <strong>kitchen building</strong> that holds them all. One line in your OpMode brings the entire machine to life.',
      code: {
        language: 'java',
        snippet: `public class Robot {
    public Drivetrain drivetrain;
    public Spindexer spindexer;
    public Claw claw;

    // One constructor wakes up the entire robot
    public Robot(HardwareMap hwMap) {
        drivetrain = new Drivetrain(hwMap);
        spindexer = new Spindexer(hwMap);
        claw = new Claw(hwMap);
    }
}

// In your TeleOp — ONE line to init everything:
Robot robot = new Robot(hardwareMap);`
      },
      check: {
        question: 'What is the main benefit of a Robot class?',
        type: 'multiple_choice',
        options: [
          { text: 'It makes the code run faster', correct: false, explanation: 'Performance isn\'t the benefit. The Robot class is about organization.' },
          { text: 'It centralizes all subsystem initialization so you don\'t repeat setup code in every OpMode', correct: true, explanation: 'Correct! Without the Robot class, every TeleOp and Autonomous file would need 50 lines of identical setup code. With it, one line does everything.' },
          { text: 'It\'s required by the FTC SDK', correct: false, explanation: 'The Robot class is a design pattern, not an SDK requirement. But it\'s a best practice every competitive team uses.' },
          { text: 'It replaces the need for subsystem classes', correct: false, explanation: 'The Robot class CONTAINS subsystems — it doesn\'t replace them. You still need the individual subsystem classes.' }
        ]
      }
    },
    {
      id: 'clean-teleop',
      title: 'The Clean TeleOp: Zero Hardware Calls',
      learn: 'Here\'s the final test of good architecture: your TeleOp file should contain <strong>zero direct hardware calls</strong>. No <code>hardwareMap.get()</code>, no <code>setPower()</code>, no <code>setPosition()</code>. It only reads gamepads and calls subsystem methods.<br><br>If you can read your TeleOp and understand the robot\'s behavior without knowing anything about motors or servos, you\'ve achieved clean architecture. The TeleOp reads inputs, makes decisions, and delegates all hardware work to subsystems.',
      code: {
        language: 'java',
        snippet: `@TeleOp(name = "Clean TeleOp")
public class CleanTeleOp extends OpMode {
    Spindexer spindexer;

    public void init() {
        spindexer = new Spindexer(hardwareMap);
    }

    public void loop() {
        // Read gamepad, set state — NO motor calls here!
        if (gamepad1.a) {
            spindexer.setState(Spindexer.SpindexerState.INTAKE);
        } else if (gamepad1.b) {
            spindexer.setState(Spindexer.SpindexerState.OUTTAKE);
        } else {
            spindexer.setState(Spindexer.SpindexerState.IDLE);
        }

        // Let the subsystem handle the hardware
        spindexer.update();
    }
}`
      },
      check: {
        question: 'Which of these lines should NEVER appear in a well-structured TeleOp?',
        type: 'multiple_choice',
        options: [
          { text: 'robot.drivetrain.drive(forward, turn)', correct: false, explanation: 'This is perfect — it\'s calling a subsystem method, not touching hardware directly.' },
          { text: 'spindexer.setState(SpindexerState.INTAKE)', correct: false, explanation: 'This is correct — setting state through a public method is exactly right.' },
          { text: 'leftMotor.setPower(gamepad1.left_stick_y)', correct: true, explanation: 'Correct! This is a direct hardware call in the OpMode. The motor should be private inside a subsystem, and the OpMode should call a method like robot.drivetrain.drive() instead.' },
          { text: 'spindexer.update()', correct: false, explanation: 'Calling update() on a subsystem is the correct pattern — it tells the state machine to apply motor powers based on current state.' }
        ]
      },
      mentorTip: 'If the intake speed needs to change from 0.8 to 1.0, you don\'t hunt through thousands of lines of TeleOp. You open Spindexer.java, change one number in the INTAKE case, done. That\'s the power of architecture.'
    }
  ];

  /* ── Phase 3 Theory Lessons (written-answer checks, rendered before code lessons) ── */
  var PHASE_3_THEORY = [
    {
      id: 'theory-sensor-physics',
      title: 'Theory: What Sensors Actually Measure',
      isTheory: true,
      learn: 'A sensor doesn\u2019t tell you truth about the world. It gives you a <strong>number</strong> that is <strong>related</strong> to something physical \u2014 filtered through physics, electronics, and noise.<br><br>A color sensor has tiny photodiodes behind colored filters. When you call <code>colorSensor.red()</code> and get 180, that number depends on: how much red light the object reflects (what you care about), ambient room lighting (what you can\u2019t control), distance to the object (light drops with distance squared), sensor angle, and surface texture.<br><br>This is why the same red game element gives <code>red = 180</code> in your workshop but <code>red = 95</code> at competition \u2014 the gym lighting is completely different.',
      check: {
        question: 'A color sensor reads red = 200 in your workshop but red = 110 at competition, even though you\'re reading the exact same red game element. (1) Name at least two physical factors that change the reading (think about light, distance, angle, surface). (2) Explain why a fixed threshold like if (red > 150) is unreliable from one room to the next.',
        type: 'written_answer',
        minWords: 30,
        rubric: {
          minConcepts: 2,
          concepts: [
            { id: 'lighting', title: 'Room lighting differs', negatable: true, label: 'ambient lighting differs between rooms', hint: 'The gym\'s lights are not the workshop\'s lights — ambient light adds to what the sensor sees.',
              phrases: ['ambient light', 'ambient lighting', 'room lighting', 'gym lighting', 'gym lights', 'lighting is different', 'lighting changed', 'different lighting', 'lights are different', 'lighting', 'ambient', 'fluorescent', 'sunlight', 'brighter room', 'darker room'],
              cooccur: [{ window: 6, groups: [['gym', 'venue', 'room', 'hall', 'competition', 'workshop', 'shop', 'garage', 'classroom', 'lab', 'ceiling', 'overhead'], ['light', 'bulb', 'lamp', 'brighter', 'dimmer', 'darker', 'brightness', 'glow', 'led']] }] },
            { id: 'distance-angle', title: 'Distance, angle or surface', negatable: true, label: 'distance, angle or surface changes the reflected light', hint: 'Reflected light drops with distance (roughly distance squared) and depends on the sensor angle and the surface.',
              phrases: ['distance', 'farther', 'further', 'closer', 'how close', 'far away', 'angle', 'tilt', 'tipped', 'crooked', 'slant', 'distance squared', 'inverse square', 'surface', 'texture', 'shiny', 'gloss', 'bumpy', 'reflect', 'how far', 'gap between'] },
            { id: 'threshold-depends', title: 'Why one cutoff fails', label: 'a fixed threshold fails because the number depends on conditions, not just colour', hint: 'The raw value is not a property of the object alone, so one cutoff cannot be right in every room.',
              phrases: ["can't use a", 'cannot use a', "won't work", 'wont work', "doesn't work", 'does not work', 'unreliable', 'not reliable', 'fails', 'breaks', 'depends on', 'varies with', 'changes with', 'different rooms', 'in one room', 'each room', 'every room', 'environment', 'conditions', 'not just the color', 'not just the colour', 'not just on the object'],
              cooccur: [{ window: 6, groups: [['threshold', 'cutoff', '150', 'one number', 'single number', 'fixed number', 'hard coded', 'hardcoded'], ['room', 'venue', 'event', 'gym', 'home', 'workshop', 'shop', 'competition', 'somewhere', 'elsewhere', 'everywhere', 'risky', 'bad idea', 'guaranteed']] },
                { window: 4, groups: [['not just', 'not only', "isn't just", 'more than just', 'than just'], ['color', 'colour', 'piece', 'object', 'ball', 'element']] }] }
          ],
          disqualifiers: [
            { negatable: true, phrases: ['sensor is broken', 'broken sensor', 'sensor is faulty', 'battery was low', 'battery is low', 'low battery'], feedback: 'The reading changed because of the environment (lighting, distance, angle), not because the sensor or battery failed.' },
            { negatable: true, phrases: ['works in every room', 'works everywhere', 'always gives the same', 'always reads the same', 'never need to change', 'same numbers for the same', 'same reading everywhere'], feedback: 'One fixed threshold does not work everywhere: the same object gives a different number under different lighting, distance and angle.' }
          ]
        }
      }
    },
    {
      id: 'theory-hsv-physics',
      title: 'Theory: Why HSV Beats RGB (The Physics)',
      isTheory: true,
      learn: 'RGB values change with lighting because they measure <strong>absolute light intensity</strong>. More ambient light = higher numbers across ALL channels.<br><br><strong>Hue</strong> (0-360\u00b0) is based on the <strong>ratio</strong> between RGB channels, not their absolute values. If your workshop has warm yellow lighting and the competition has cool fluorescents, absolute RGB changes dramatically \u2014 but the ratio stays roughly the same.<br><br>This is the same physics behind why your eyes can identify a red apple in sunlight, shade, or under fluorescent lights \u2014 your brain automatically adjusts for brightness and extracts the color ratio. <strong>Saturation</strong> tells you if it\u2019s a vivid color or just white/gray. <strong>Value</strong> tells you if the sensor sees something (bright) or empty air (dark).',
      check: {
        question: 'Explain in your own words why Hue is more stable than raw RGB values across different lighting conditions. Include: (1) what RGB values measure (absolute intensity), (2) what Hue is based on (the ratio between channels), and (3) what happens to each when the lighting changes.',
        type: 'written_answer',
        minWords: 30,
        rubric: {
          minConcepts: 2,
          concepts: [
            { id: 'rgb-absolute', title: 'RGB is raw brightness', label: 'RGB measures absolute light intensity', hint: 'RGB numbers are raw brightness — more light raises every channel.',
              phrases: ['absolute', 'brightness', 'intensity', 'raw light', 'how much light', 'how bright', 'how strong', 'raw amount', 'amount of light', 'count of light', 'all three channels', 'all channels', 'every channel', 'scale up', 'scale down', 'go up together', 'drop together', 'rise together'],
              cooccur: [{ window: 3, groups: [['all', 'every', 'each', 'all three', 'all of them'], ['go up', 'go down', 'drop', 'rise', 'fall', 'shrink', 'smaller', 'bigger', 'follow along', 'scale']] }] },
            { id: 'hue-ratio', title: 'Hue compares the channels', negatable: true, label: 'Hue is a ratio between the channels', hint: 'Hue comes from how the red, green and blue channels compare to each other, not their size.',
              phrases: ['ratio', 'ratios', 'relationship between', 'relative', 'proportion', 'proportions', 'percentage', 'compared to each other', 'relation between'],
              cooccur: [{ window: 5, groups: [['compare', 'against', 'versus', 'balance', 'split', 'stack up', 'bigger than', 'larger than'], ['each other', 'one another', 'the others', 'the other two', 'the rest', 'channel', 'between them', 'green', 'blue']] }] },
            { id: 'lighting-effect', title: 'Hue stays about the same', label: 'when light changes, RGB shifts but the ratio (Hue) stays about the same', hint: 'Dimmer light lowers all three channels together, so their ratio — and the Hue — barely moves.',
              phrases: ['stays the same', 'stays roughly', 'stay the same', 'stays about', 'about the same', 'nearly the same', 'almost the same', 'pretty much the same', 'basically the same', 'barely moves', 'barely change', 'hardly change', 'stays put', 'stable', 'unchanged', 'roughly the same', "doesn't change", 'does not change', 'cancels out', 'cancel out', 'same amount', 'together'],
              cooccur: [{ window: 4, groups: [['hue', 'ratio', 'balance', 'split'], ['same', 'unchanged', 'stable', 'steady', 'stays', 'holds up']] },
                { window: 4, groups: [['hue', 'ratio', 'balance', 'split'], ["doesn't", 'does not', "won't", 'barely', 'hardly'], ['change', 'move', 'shift']] }] }
          ],
          disqualifiers: [
            { negatable: true, phrases: ['rgb is more stable', 'rgb is the more stable', 'rgb values are more stable', 'rgb is better', 'use raw rgb', 'hue is the absolute', 'hue is absolute', 'hue is the brightness', 'hue measures brightness', 'hue measures the brightness'], feedback: 'It is the other way round: RGB values are raw brightness and shift with the light, while Hue is the ratio between the channels, so Hue is the stable one.' },
            { negatable: true, phrases: ['hue photodiode', 'measures hue directly', 'dedicated hue', 'not affected by light at all', 'hue sensor'], feedback: 'Hue is computed from the same RGB channels, not measured by a separate part; it is more stable because it is a ratio, not because it ignores light.' }
          ]
        }
      }
    },
    {
      id: 'theory-noise',
      title: 'Theory: Signal vs Noise',
      isTheory: true,
      learn: 'Every sensor reading = <strong>signal</strong> (real value) + <strong>noise</strong> (random variation). Sources of noise in FTC: <strong>electronic noise</strong> (ADC precision limits cause \u00b11-3 count fluctuation), <strong>mechanical vibration</strong> (robot shakes while driving, sensor moves relative to surface), <strong>electromagnetic interference</strong> (spinning motors generate fields that induce currents in sensor wires).<br><br>A distance reading of 15.2cm means the wall is <strong>probably</strong> between 14.5-15.9cm. Next cycle it might read 14.8 or 15.5 even though nothing moved. Reacting to one reading is dangerous \u2014 one noisy spike of 8cm triggers your state transition when the wall is actually 14cm away.<br><br><strong>Filtering</strong> combats noise: threshold counting (require N consecutive readings), moving average (average last 5 readings), or exponential smoothing (<code>filtered = \u03b1 \u00d7 new + (1-\u03b1) \u00d7 previous</code>).',
      check: {
        question: 'Your distance sensor reads: 15, 14, 3, 15, 14, 10, 9, 8. The reading of 3 is clearly noise. (1) Say what goes wrong if the code reacts to that single reading. (2) Explain how a moving average handles a one-off spike. (3) Compute the moving average with window size 3 at the point where the raw reading was 3 — show the numbers.',
        type: 'written_answer',
        minWords: 30,
        rubric: {
          minConcepts: 3,
          concepts: [
            { id: 'spike-reaction', title: 'One spike misleads the robot', label: 'reacting to one noisy reading causes a false reaction', hint: 'One glitch would make the robot think something is suddenly close and do the wrong thing.',
              phrases: ['outlier', 'spike', 'glitch', 'false', 'overreact', 'over-react', 'wrong decision', 'wrong thing', 'trigger', 'react to', 'reacting to', 'one reading', 'single reading', 'one bad', 'one noisy', 'individual reading', 'suddenly'],
              cooccur: [{ window: 4, groups: [['act on', 'trust', 'believe', 'listen to', 'respond to', 'go by', 'goes by'], ['3', 'reading', 'number', 'value']] }] },
            { id: 'averaging', title: 'An average dilutes it', negatable: true, label: 'an average blends the spike with its neighbours', hint: 'Averaging the last few readings dilutes a single bad value instead of acting on it.',
              phrases: ['average', 'averaging', 'averages', 'smooth', 'smooths', 'dilute', 'diluted', 'blend', 'blends', 'neighbours', 'neighbors', 'last three', 'last 3', 'window'] },
            { id: 'value', title: 'The average is about 10.7', label: 'the window-3 average at that point is (15 + 14 + 3) / 3 ≈ 10.7', hint: 'Average the reading with the two before it: (15 + 14 + 3) / 3 = 32 / 3 ≈ 10.7.',
              phrases: ['10.7', '10.67', '10.6', '10.66', '32/3', '32 / 3', '32 over 3', '32 divided by 3', '10 2/3', 'ten and two thirds', '10 and two thirds', 'about 11', 'around 11', 'approximately 11', 'roughly 11', 'nearly 11', '11'] }
          ],
          disqualifiers: [
            { negatable: true, phrases: ['would show 15', 'would be 3', 'would show 3', 'ignores the bad value', 'ignore any reading', 'skips the bad', 'throws away'], feedback: 'A moving average includes every reading — it dilutes the spike rather than dropping it: (15 + 14 + 3) / 3 ≈ 10.7.' }
          ]
        }
      }
    },
    {
      id: 'theory-closed-loop-thinking',
      title: 'Theory: Open-Loop vs Closed-Loop Thinking',
      isTheory: true,
      learn: 'The difference between a beginner and a competition-ready programmer is how they think about <strong>uncertainty</strong>.<br><br><strong>Open-loop thinking:</strong> "Set motor to 0.5 for 2 seconds and the robot will drive 40 inches." Assumes the world is deterministic.<br><br><strong>Closed-loop thinking:</strong> "I want the robot at position (36, 72). I\u2019ll continuously measure where it actually is, compare to where I want it, and adjust." Accepts that the world is noisy and builds correction into the system.<br><br>Every time you write sensor code, ask: <strong>"What happens if this reading is wrong?"</strong> If the answer is "the robot does something dangerous or stupid," you need a fallback.',
      check: {
        question: 'Compare open-loop and closed-loop approaches to driving a robot to a specific position. Include: (1) what open-loop relies on (a fixed command, no measurement), (2) what closed-loop does (measure, compare to the target, correct, repeat), (3) why closed-loop is more reliable \u2014 name a real source of variation, and (4) what physically flows around the "loop" and where.',
        type: 'written_answer',
        minWords: 30,
        rubric: {
          minConcepts: 3,
          concepts: [
            { id: 'open-loop', title: 'Open-loop never checks', label: 'open-loop runs a fixed command with no feedback', hint: 'Open-loop sets a power for a time and hopes; nothing checks the result.',
              phrases: ['no feedback', 'without feedback', "doesn't check", 'does not check', 'hope', 'hopes', 'assumes', 'fixed time', 'fixed power', 'set time', 'just a command', 'blind', 'no sensor', 'no sensors', 'without sensors', "doesn't use sensors", 'does not use sensors', "doesn't measure", 'does not measure', 'without measuring', 'without checking', 'pre-planned', 'preplanned'],
              cooccur: [{ window: 2, groups: [['never', 'not', 'no', 'nothing', 'without', "doesn't", "don't", "isn't"], ['check', 'look', 'measure', 'know', 'see', 'verify', 'feedback']] }] },
            { id: 'closed-loop', title: 'Closed-loop measures and corrects', label: 'closed-loop measures, compares and corrects repeatedly', hint: 'Closed-loop reads a sensor, compares to the target and adjusts the motors, over and over.',
              phrases: ['measure', 'measures', 'measuring', 'sensor', 'sensors', 'compare', 'compares', 'correct', 'corrects', 'correcting', 'adjust', 'adjusts', 'adjusting', 'feedback'],
              cooccur: [{ window: 8, groups: [['how far', 'error', 'gap', 'difference', 'distance'], ['target', 'goal', 'setpoint', 'want', 'should be']] }] },
            { id: 'variation', title: 'A real source of variation', label: 'closed-loop copes with real variation (battery, friction, slip)', hint: 'The same command gives different results when battery voltage, friction or wheel slip change.',
              phrases: ['battery', 'voltage', 'friction', 'slip', 'slipping', 'wheel slip', 'weight', 'variation', 'varies', 'vary', 'noise', 'noisy', 'not deterministic', 'unpredictable'] },
            { id: 'loop-flow', title: 'What flows around the loop', label: 'the loop is information flowing sensor \u2192 controller \u2192 motor \u2192 world \u2192 sensor', hint: 'The motors move the robot, the sensor measures the result, and that measurement feeds back into the controller.',
              phrases: ['sensor to', 'sensors to', 'feeds back', 'fed back', 'flows back', 'back to the controller', 'back into', 'output feeds', 'robot moves', 'measure the result', 'measures the result', 'reads again', 'read again', 'measure again', 'flow of information', 'information flows'],
              cooccur: [{ window: 6, groups: [['sensor', 'encoder', 'odometry', 'dead wheels', 'pods', 'measurement', 'reading', 'position'], ['code', 'controller', 'hub', 'program', 'brain']] },
                { window: 5, groups: [['the loop'], ['information', 'info', 'measurement', 'data', 'position', 'reading']] }] }
          ],
          disqualifiers: [
            { negatable: true, phrases: ['while loop', 'infinite loop', 'for loop', 'stuck in a loop', 'code loop'], feedback: 'The "loop" is the physical flow of information (sensor \u2192 controller \u2192 motor \u2192 robot \u2192 sensor), not a loop statement in code.' },
            { negatable: true, phrases: ['open-loop is better', 'open loop is better', 'open-loop is more reliable', 'open loop is more reliable', 'open-loop is the more reliable', 'open loop is the more reliable', 'open-loop is the better', 'open loop is the better', 'open-loop is more accurate', 'open loop is more accurate', 'closed-loop has no feedback', 'closed loop has no feedback'], feedback: 'Open-loop is simpler, but it cannot correct itself, so closed-loop is the more reliable approach.' }
          ]
        }
      }
    }
  ];

  /* ══════════════════════════════════════════════════════════════════════════
     PHASE 3 LESSON CONTENT — "Make It Smart"
     ══════════════════════════════════════════════════════════════════════ */
  var PHASE_3_LESSONS = [
    {
      id: 'why-sensors',
      title: 'From Blind to Aware',
      learn: 'Up until now, your robot has been essentially blind. In TeleOp, the <em>human</em> is the sensor. In autonomous, without sensors, you\'re stuck writing code like <code>setPower(0.5); sleep(2000);</code> and <em>hoping</em> the robot ends up in the right spot.<br><br>This is called <strong>open-loop control</strong> — you send a command and assume the outcome is correct. But battery voltage changes, wheels slip on foam tiles, and other robots bump you. Sensors give your robot <strong>closed-loop awareness</strong>: instead of hoping, it <em>knows</em>.',
      check: {
        question: 'Why does time-based autonomous (sleep + fixed power) fail in competition?',
        type: 'multiple_choice',
        options: [
          { text: 'The field is too big for timed movements', correct: false, explanation: 'Field size isn\'t the issue — the problem is that identical motor power produces different distances under different conditions.' },
          { text: 'Battery voltage, wheel slip, and collisions all change how far the robot actually moves', correct: true, explanation: 'Correct! At full battery, 0.5 power drives 1.2 m/s. At half battery, same power gives 0.9 m/s. Your autonomous that worked in practice misses every target in competition.' },
          { text: 'The FTC SDK doesn\'t support sleep() in autonomous', correct: false, explanation: 'sleep() works in LinearOpMode. The problem isn\'t technical — it\'s that the real world is unpredictable.' },
          { text: 'Referees penalize robots that use timing', correct: false, explanation: 'There\'s no rule against it. The problem is reliability, not legality.' }
        ]
      }
    },
    {
      id: 'sensor-types',
      title: 'FTC Sensor Types',
      learn: 'FTC robots commonly use three sensor categories:<br><br><strong>Touch Sensors</strong> — the simplest. Returns <code>true</code> or <code>false</code>. Great for detecting when a mechanism hits a physical limit.<br><br><strong>Distance Sensors</strong> — returns a number in cm or inches. Detects walls, game elements, or alignment targets.<br><br><strong>Color Sensors</strong> — returns RGB values. Identifies game elements, detects field lines, sorts objects. Connecting them to code uses the same Hardware Map pattern from Phase 1.',
      code: {
        language: 'java',
        snippet: `// Declare — same pattern as motors
ColorSensor colorSensor;
DistanceSensor distanceSensor;
TouchSensor touchSensor;

// Map (inside init)
colorSensor = hardwareMap.get(ColorSensor.class, "color_sensor");
distanceSensor = hardwareMap.get(DistanceSensor.class, "distance_sensor");
touchSensor = hardwareMap.get(TouchSensor.class, "touch_sensor");

// Read values
boolean isPressed = touchSensor.isPressed();
double distanceCM = distanceSensor.getDistance(DistanceUnit.CM);
int red = colorSensor.red();
int blue = colorSensor.blue();`
      },
      check: {
        question: 'Which sensor type returns a boolean (true/false)?',
        type: 'multiple_choice',
        options: [
          { text: 'Color Sensor', correct: false, explanation: 'Color sensors return numeric RGB values (integers), not booleans.' },
          { text: 'Distance Sensor', correct: false, explanation: 'Distance sensors return a double (number in cm/inches), not a boolean.' },
          { text: 'Touch Sensor', correct: true, explanation: 'Correct! Touch sensors are the simplest — isPressed() returns true or false. That\'s it.' },
          { text: 'Encoder', correct: false, explanation: 'Encoders return integer tick counts, not booleans.' }
        ]
      }
    },
    {
      id: 'color-hsv',
      title: 'Color Detection: Use HSV, Not RGB',
      learn: 'Raw RGB values from a color sensor change dramatically based on lighting, distance, and surface texture. A value of <code>red = 180</code> might mean "red" in one room and "orange" in another.<br><br>The solution: convert to <strong>HSV</strong> (Hue, Saturation, Value). <strong>Hue</strong> is the actual color on a 0-360 degree wheel and is much more stable across lighting conditions. Red is roughly 0-30 or 330-360, Blue is roughly 200-260. Always test your thresholds at the actual competition venue.',
      code: {
        language: 'java',
        snippet: `// Convert RGB to HSV for stable color detection
float[] hsvValues = new float[3];
Color.RGBToHSV(
    colorSensor.red(),
    colorSensor.green(),
    colorSensor.blue(),
    hsvValues
);
float hue = hsvValues[0]; // 0-360 degrees

// Classify by hue range (with tolerance!)
if (hue > 5 && hue < 35) {
    // Red detected
} else if (hue > 200 && hue < 260) {
    // Blue detected
}`
      },
      check: {
        question: 'Why is HSV better than raw RGB for color detection in FTC?',
        type: 'multiple_choice',
        options: [
          { text: 'HSV uses less memory than RGB', correct: false, explanation: 'Both use similar memory. The advantage is about detection reliability, not performance.' },
          { text: 'Hue is stable across different lighting conditions, unlike raw RGB values', correct: true, explanation: 'Correct! Raw RGB changes with room brightness, distance to object, and surface texture. Hue (the actual color angle) stays consistent, making detection far more reliable at competition.' },
          { text: 'The FTC SDK only supports HSV', correct: false, explanation: 'The SDK supports both. HSV is a choice for reliability, not a requirement.' },
          { text: 'HSV can detect more colors than RGB', correct: false, explanation: 'Both represent the same color space. HSV just organizes it in a way that\'s easier to classify programmatically.' }
        ]
      },
      mentorTip: 'Always test your hue thresholds at the actual competition venue. The lighting at a school gym is very different from your workshop. Build in tolerance — don\'t check hue == 15, check hue > 5 && hue < 35.'
    },
    {
      id: 'sensor-decisions',
      title: 'Making Decisions with Sensor Data',
      learn: 'Reading a sensor is useless unless you <em>do something</em> with it. This is where state machines from Phase 2 become essential. Instead of a blocking <code>while</code> loop that freezes everything, use your state machine to check sensor values each cycle and transition when the condition is met.<br><br>The loop runs 50 times per second — each cycle, the state machine asks "what state am I in?" and "should I transition?" This means multiple subsystems work simultaneously.',
      code: {
        language: 'java',
        snippet: `switch (currentState) {
    case DRIVING_TO_WALL:
        drivetrain.drive(0.4, 0.0);
        if (distanceSensor.getDistance(DistanceUnit.CM) <= 10) {
            currentState = AutoState.AT_WALL;
        }
        break;

    case AT_WALL:
        drivetrain.stop();
        // React — pick up game element, change direction, etc.
        currentState = AutoState.DONE;
        break;

    case DONE:
        drivetrain.stop();
        break;
}`
      },
      check: {
        question: 'What is the advantage of checking sensor values inside a state machine vs. a while loop?',
        type: 'multiple_choice',
        options: [
          { text: 'State machines read sensors more accurately', correct: false, explanation: 'Both read the same sensor values. The advantage is about control flow, not sensor accuracy.' },
          { text: 'Nothing blocks — other subsystems can run simultaneously while waiting for the sensor condition', correct: true, explanation: 'Correct! A while loop blocks everything until the condition is met. A state machine checks the condition 50 times per second without stopping other subsystems from running.' },
          { text: 'State machines use less CPU', correct: false, explanation: 'CPU usage is similar. The benefit is that the loop keeps running for ALL subsystems, not just the one waiting on a sensor.' },
          { text: 'While loops don\'t work with sensors', correct: false, explanation: 'While loops work fine technically — the problem is they block everything else while waiting.' }
        ]
      }
    },
    {
      id: 'sensor-filtering',
      title: 'Sensor Filtering: Don\'t Trust One Reading',
      learn: 'Sensors are noisy. A distance sensor might read 15, 14, <strong>3</strong>, 15, 14 — that 3 was a glitch. If you react to every single reading, your robot behaves erratically.<br><br>The simplest fix is <strong>threshold counting</strong>: require multiple consecutive readings before triggering a state transition. This filters out single-frame glitches while still reacting quickly to real changes.',
      code: {
        language: 'java',
        snippet: `int closeReadingCount = 0;
int REQUIRED_COUNT = 3; // Need 3 in a row

// Inside DRIVING_TO_WALL state:
if (distanceSensor.getDistance(DistanceUnit.CM) <= 10) {
    closeReadingCount++;
    if (closeReadingCount >= REQUIRED_COUNT) {
        currentState = AutoState.AT_WALL;
    }
} else {
    closeReadingCount = 0; // Reset on a far reading
}`
      },
      check: {
        question: 'Your distance sensor reads: 15, 14, 3, 15, 14, 10, 9, 8. With REQUIRED_COUNT = 3, at which reading does the state transition trigger?',
        type: 'multiple_choice',
        options: [
          { text: 'At the "3" reading (first time below 10)', correct: false, explanation: 'The 3 is a single glitch. The counter goes to 1, then resets when the next reading is 15.' },
          { text: 'At the "8" reading (third consecutive reading below 10)', correct: true, explanation: 'Correct! The counter starts at 10 (count=1), then 9 (count=2), then 8 (count=3). Three consecutive readings below threshold triggers the transition. The glitch at 3 was correctly filtered out.' },
          { text: 'At the "10" reading', correct: false, explanation: 'That\'s only count=1. You need 3 consecutive readings below threshold.' },
          { text: 'It never triggers because the 3 was a glitch', correct: false, explanation: 'The 3 was indeed a glitch, but the three consecutive readings of 10, 9, 8 at the end are real and trigger the transition.' }
        ]
      }
    },
    {
      id: 'auto-structure',
      title: 'Autonomous Structure: State Machine Pattern',
      learn: 'For competition autonomous, use an <strong>Iterative OpMode with a state machine</strong>. It\'s more code upfront but much more powerful: non-blocking, multiple subsystems act at once, and it scales to complex routines.<br><br>Key patterns: use <code>ElapsedTime</code> instead of <code>sleep()</code>. Call <code>update()</code> on <strong>every</strong> subsystem <strong>outside</strong> the switch statement so they run regardless of which state you\'re in. Display current state via telemetry — always.',
      code: {
        language: 'java',
        snippet: `enum AutoPhase {
    DRIVE_FORWARD, SCAN_COLOR,
    REACT_TO_COLOR, PARK, DONE
}
AutoPhase phase = AutoPhase.DRIVE_FORWARD;
ElapsedTime timer = new ElapsedTime();

public void loop() {
    switch (phase) {
        case DRIVE_FORWARD:
            robot.drivetrain.drive(0.4, 0.0);
            if (distanceSensor.getDistance(DistanceUnit.CM) <= 15) {
                robot.drivetrain.stop();
                timer.reset();
                phase = AutoPhase.SCAN_COLOR;
            }
            break;
        // ... more states
    }

    // CRITICAL: update ALL subsystems every loop
    robot.drivetrain.update();
    robot.intake.update();
    telemetry.addData("Phase", phase);
    telemetry.update();
}`
      },
      check: {
        question: 'Where should subsystem update() calls go in an autonomous state machine?',
        type: 'multiple_choice',
        options: [
          { text: 'Inside each case of the switch statement', correct: false, explanation: 'If update() is only inside DRIVE_FORWARD, the intake won\'t respond in SCAN_COLOR. Every subsystem needs updating every cycle.' },
          { text: 'Outside the switch statement, so they run every loop regardless of state', correct: true, explanation: 'Correct! Subsystem update() calls go AFTER the switch, at the bottom of loop(). This ensures every subsystem runs its state machine every cycle, no matter which autonomous phase you\'re in.' },
          { text: 'In the init() method', correct: false, explanation: 'init() runs once before the match. update() needs to run 50 times per second during the match.' },
          { text: 'Only when the subsystem is actively being used', correct: false, explanation: 'Even "idle" subsystems need update() to maintain their state (like holding position or running a PID loop).' }
        ]
      },
      mentorTip: 'This season, a critical bug involved follower.update() being called both directly AND inside robot.update(). The robot got double-updated every cycle, causing erratic path following. Know exactly where your update() calls are.'
    },
    {
      id: 'common-pitfalls',
      title: 'Common Sensor Pitfalls',
      learn: 'Before building your deliverable, learn from mistakes already made:<br><br><strong>1. Hardware Map mismatch</strong> — still the #1 bug. Copy-paste names, never type from memory.<br><strong>2. "Works on the table" problem</strong> — always test on actual foam tiles, not with the robot lifted up.<br><strong>3. Single-reading trap</strong> — use threshold counting, never react to one sensor reading.<br><strong>4. Missing update() call</strong> — you set a subsystem state but nothing happens because update() isn\'t being called.<br><strong>5. Distance sensor angle</strong> — distance sensors measure in a cone, not a laser. A slight angle might detect the floor instead of the wall.',
      check: {
        question: 'You set spindexer.setState(INTAKE) but the motor doesn\'t spin. What\'s the most likely cause?',
        type: 'multiple_choice',
        options: [
          { text: 'The motor is broken', correct: false, explanation: 'Hardware failure is possible but rare. Check software first.' },
          { text: 'You forgot to call spindexer.update() in your loop', correct: true, explanation: 'Correct! setState() only changes the enum variable. The actual motor power is applied inside update() via the switch statement. If update() isn\'t called, the state changes but nothing happens physically.' },
          { text: 'The enum value is wrong', correct: false, explanation: 'Enums are type-safe — if INTAKE exists and you selected it, it\'s correct. The issue is that the state machine isn\'t being run.' },
          { text: 'The battery is too low', correct: false, explanation: 'Low battery would cause slow movement, not zero movement. A completely silent motor points to a code issue.' }
        ]
      }
    }
  ];

  /* ══════════════════════════════════════════════════════════════════════════
     PHASE 4 LESSON CONTENT — "Make It Precise"
     ══════════════════════════════════════════════════════════════════════ */
  /* ── Phase 4 Theory Lessons (written-answer checks, rendered before code lessons) ── */
  var PHASE_4_THEORY = [
    {
      id: 'theory-open-loop',
      title: 'Theory: Why Open-Loop Control Fails',
      isTheory: true,
      learn: 'Imagine throwing a basketball at a hoop <strong>with your eyes closed</strong>. You line up, throw with a specific force, and hope. That\u2019s <strong>open-loop control</strong> \u2014 executing a pre-planned action without checking the result.<br><br>In FTC, open-loop looks like <code>setPower(0.5); sleep(2000);</code> \u2014 run at 50% for 2 seconds and hope it\u2019s the right distance. It fails because:<br><br><strong>Battery voltage drops</strong> during a match (13.5V \u2192 12.0V), so the same power command produces different speeds. <strong>Friction varies</strong> across the field \u2014 dusty tiles vs clean tiles. <strong>Weight changes</strong> when you pick up game elements, shifting the center of gravity. Open-loop assumes a perfectly predictable world. The world is not predictable.',
      check: {
        question: 'Explain in 2-3 sentences why running a motor at 0.5 power for 2 seconds does NOT guarantee the robot travels the same distance every time. Name at least two physical factors that cause variation (for example battery voltage, friction, wheel slip, weight), and say what is missing that would let the robot correct itself.',
        type: 'written_answer',
        minWords: 30,
        rubric: {
          minConcepts: 2,
          concepts: [
            { id: 'battery', title: 'Battery voltage drops', negatable: true, label: 'battery voltage changes the speed for the same power', hint: 'Motor power is a fraction of battery voltage, and the battery drains during a match.',
              phrases: ['battery', 'voltage', 'drains', 'charge', 'volts'] },
            { id: 'friction-slip-weight', title: 'Friction, slip or weight', negatable: true, label: 'friction, wheel slip, surface or weight vary', hint: 'Floor surface, dust, wheel slip, load and motor temperature all change how far the wheels move the robot.',
              phrases: ['friction', 'slip', 'slipping', 'weight', 'load', 'heavier', 'carpet', 'tile', 'tiles', 'dust', 'dusty', 'temperature', 'surface', 'traction'] },
            { id: 'no-feedback', title: 'Nothing measures the distance', label: 'nothing measures the distance, so nothing corrects the error', hint: 'Time-based driving has no feedback — no encoder or sensor tells the code how far it really went.',
              phrases: ['no feedback', 'without feedback', 'nothing is measuring', 'nothing measures', 'not measuring', "doesn't measure", 'does not measure', 'never corrected', 'no correction', "can't correct", 'cannot correct', 'no sensor', 'no sensors', 'open loop', 'open-loop', 'blind', "doesn't check", 'no encoder', 'no encoders', 'time-based', 'time based', 'nothing to correct', "can't fix", 'cannot fix', 'no way to fix', 'no way to correct'],
              cooccur: [{ window: 3, groups: [['never', 'not', 'no', 'nothing', 'nobody', 'without', "doesn't", "don't", "isn't", "can't"], ['check', 'measure', 'know', 'see', 'find out', 'watch', 'track', 'idea', 'feedback']] }] }
          ],
          disqualifiers: [
            { negatable: true, phrases: ['does travel the same', 'always the same speed', 'same distance every time', 'travels the same distance', 'will be the same'], feedback: 'The same power command really does give different distances — battery voltage and friction change the result.' }
          ]
        }
      }
    },
    {
      id: 'theory-pid-physics',
      title: 'Theory: PID as Physical Forces',
      isTheory: true,
      learn: '<strong>P = A Spring.</strong> Attach a spring between your robot and the target. Far away \u2192 strong pull. Close \u2192 gentle pull. <code>force = kP \u00d7 error</code>. High kP = stiff spring (aggressive correction, might overshoot and oscillate). Low kP = loose spring (slow approach, might never arrive).<br><br><strong>D = A Shock Absorber.</strong> A spring alone oscillates \u2014 that\u2019s why cars have shock absorbers. D resists motion proportional to speed of approach. <code>braking = kD \u00d7 speed_of_approach</code>. It prevents the robot from blowing past the target.<br><br><strong>I = Impatience.</strong> Sometimes P gets you close but friction prevents the last bit of movement. I accumulates error over time, building up extra force until it pushes past friction. Danger: too much accumulation = <strong>integral windup</strong> = massive overshoot once the robot finally moves.<br><br><strong>F = Anti-Gravity.</strong> If an arm needs 0.15 power just to hold position against gravity, kF provides that baseline so PID only handles corrections. Remove the constant load so the fine-tuning system can focus.',
      check: {
        question: 'Using the spring analogy, explain what happens physically when kP is set too high on a drivetrain: (1) what a too-stiff spring does to the robot as it approaches the target, (2) why the robot ends up past the target, and (3) what the resulting back-and-forth motion is called.',
        type: 'written_answer',
        minWords: 30,
        rubric: {
          minConcepts: 2,
          concepts: [
            { id: 'stiff-pull', title: 'Pulls too hard', negatable: true, label: 'a stiff spring pulls too hard / accelerates the robot aggressively', hint: 'With a high kP the "spring" is stiff: even a small error produces a strong pull.',
              phrases: ['stiff', 'too strong', 'pulls too hard', 'pull too hard', 'pulled too hard', 'hard pull', 'aggressive', 'accelerates hard', 'too much force', 'yanks', 'yank', 'strong pull', 'too hard', 'tight', 'full power'],
              cooccur: [{ window: 3, groups: [['pull', 'tug', 'yank', 'drag', 'push', 'shove', 'force'], ['hard', 'harder', 'huge', 'big', 'strong', 'stronger', 'too much', 'way too']] }] },
            { id: 'overshoot', title: 'Overshoots the target', negatable: true, label: 'the robot overshoots because it cannot stop instantly', hint: 'Momentum carries the robot past the target.',
              phrases: ['overshoot', 'past the target', 'past the setpoint', 'past it', "can't stop", 'cannot stop', 'momentum', 'carries it past', 'blows past', 'goes past', 'shoots past', 'flies past'],
              cooccur: [{ window: 2, groups: [['fly', 'goes', 'went', 'roll', 'shoot', 'blow', 'zoom', 'coast', 'end up', 'slide'], ['past', 'by', 'beyond', 'through']] },
                { window: 3, groups: [['too fast'], ['stop', 'brake']] }] },
            { id: 'oscillation', title: 'Back and forth: oscillation', negatable: true, label: 'it gets pulled back and forth \u2014 oscillation', hint: 'Pulled back past the target again and again, the robot oscillates instead of settling.',
              phrases: ['oscillat', 'back and forth', 'back-and-forth', 'bounce', 'bounces', 'bouncing', 'never settles', "doesn't settle", 'keeps correcting', 'keeps overshooting'] }
          ],
          disqualifiers: [
            { negatable: true, phrases: ['too loose', 'loose spring', 'stops short', 'never reaches', 'weak spring', 'not enough pull'], feedback: 'A high kP is a stiff spring, not a loose one \u2014 it overshoots rather than stopping short.' }
          ]
        }
      }
    },
    {
      id: 'theory-odometry',
      title: 'Theory: How Odometry Tracks Position',
      isTheory: true,
      learn: 'Dead wheels are unpowered wheels with encoders that roll freely \u2014 no motor torque means no slip. Each loop cycle (50/sec), the system: reads encoder ticks \u2192 converts to distance \u2192 calculates heading change from left/right wheel difference \u2192 uses <strong>trigonometry</strong> to compute new (x, y).<br><br>The key math: <code>\u0394heading = (rightDistance - leftDistance) / trackWidth</code>. Then: <code>\u0394x = forwardDistance \u00d7 cos(heading)</code>, <code>\u0394y = forwardDistance \u00d7 sin(heading)</code>.<br><br><strong>Why calibration is critical:</strong> Heading calculation divides by track width. If track width is off by 1mm, every heading calculation is slightly wrong. Over 100 inches of driving, these errors <strong>compound</strong> \u2014 the robot thinks it\u2019s facing north when it\u2019s actually 5\u00b0 east. Then every position calculation uses the wrong heading for the trig, making (x, y) drift even on a straight path.',
      check: {
        question: 'A robot drives in a straight line for 100 inches, but the odometry track width is calibrated 2mm too wide. Explain: (1) how heading is computed from the two dead wheels (what the track width divides), (2) what a too-large track width does to the computed heading over time, and (3) why a wrong heading makes the reported (x, y) position drift even on a perfectly straight path.',
        type: 'written_answer',
        minWords: 30,
        rubric: {
          minConcepts: 2,
          concepts: [
            { id: 'heading-formula', title: 'Difference over track width', negatable: true, label: 'heading change = (right − left) ÷ track width', hint: 'The difference between the left and right wheel distances is divided by the track width.',
              phrases: ['divid', 'divisor', 'difference between the left', 'difference between left', 'left and right wheel', 'left/right', 'right minus left', 'right - left', 'wheel difference', 'divided by'] },
            { id: 'heading-drift', title: 'Heading under-reports and drifts', negatable: true, label: 'the computed heading under-reports turning and drifts from the true heading', hint: 'Dividing by a bigger number makes every heading change smaller than reality, and the error accumulates.',
              phrases: ['heading drift', 'heading drifts', 'heading slowly', 'under-report', 'under report', 'underreport', 'less than the real', 'smaller than', 'changes less', 'drifts away', 'drift away', 'wrong heading', 'heading is wrong', 'heading will be wrong', 'heading error', 'accumulate', 'compound', 'builds up', 'too small', 'reported heading', 'under-count', 'undercount'],
              cooccur: [{ window: 3, groups: [['turn', 'heading', 'angle', 'rotation'], ['less', 'smaller', 'too small', 'shrink', 'under']] },
                { window: 3, groups: [['error', 'mismatch', 'miss', 'mistake'], ['add up', 'pile up', 'stack up', 'build up', 'grow', 'accumulat', 'compound']] }] },
            { id: 'position-drift', title: 'Position drifts sideways', negatable: true, label: 'each position step is added along the wrong heading, so x/y curve away', hint: 'Every Δx/Δy uses cos/sin of the estimated heading — a wrong angle points each step slightly sideways.',
              phrases: ['along the wrong heading', 'direction of the estimated heading', 'wrong direction', 'uses the heading', 'trig', 'cos', 'sin', 'x and y', 'x/y', 'curves away', 'sideways', 'position drift', 'position drifts', 'drift sideways', 'each step', 'every step', 'each little step', 'position update', 'position estimate', 'wrong angle'] }
          ],
          disqualifiers: [
            { negatable: true, phrases: ["doesn't affect heading", 'does not affect heading', 'heading stays correct', 'heading stays the same', 'only makes the robot think it drove farther', 'only affects distance'], feedback: 'Track width is the divisor in the heading calculation, so a wrong value changes the heading estimate directly.' },
            { negatable: true, phrases: ['multiplied by the track width', 'multiply by the track width', 'multiplying by the track width', 'times the track width'], feedback: 'The heading change is the right-minus-left difference divided by the track width, not multiplied by it.' }
          ]
        }
      }
    },
    {
      id: 'theory-bezier',
      title: 'Theory: How Bezier Curves Work',
      isTheory: true,
      learn: 'A Bezier curve uses <strong>control points</strong> that shape the path like magnets \u2014 they pull the curve toward them without the robot passing through them.<br><br>The math is nested linear interpolation. For a straight line: <code>P(t) = (1-t)\u00d7A + t\u00d7B</code> where t goes from 0 to 1. For a curve with control point C: interpolate A\u2192C, then C\u2192B, then interpolate between those two results. The result is a smooth arc.<br><br><strong>Why this matters:</strong> Jerky paths (drive, stop, turn 90\u00b0, drive) waste time accelerating and decelerating at every corner. Bezier curves let the robot maintain speed through turns by following a continuous arc. Control point placement determines the shape: close to start = tight initial turn, far from path = wide dramatic arc.',
      check: {
        question: 'You have a start pose at (24, 24) and an end pose at (120, 24). You place a control point at (72, 96). Describe the resulting Bezier curve: (1) where it starts and ends, (2) which direction it arcs and whether it actually passes through the control point, and (3) one reason to choose this curve instead of a straight line.',
        type: 'written_answer',
        minWords: 30,
        rubric: {
          minConcepts: 2,
          concepts: [
            { id: 'endpoints', title: 'Where it starts and ends', negatable: true, label: 'starts at (24, 24) and ends at (120, 24)', hint: 'The curve begins at the start pose and finishes at the end pose.',
              phrases: ['starts at', 'start at', 'begins at', 'ends at', 'end at', 'finishes at', '24 24', '120 24', 'from 24', 'to 120', 'start pose', 'end pose'] },
            { id: 'arc-direction', title: 'Arcs toward, never through', label: 'it arcs upward toward the control point without passing through it', hint: 'The control point pulls the curve toward it like a magnet, but the path never reaches it.',
              phrases: ['toward', 'towards', 'upward', 'upwards', 'bows', 'bow', 'arcs', 'arc', 'hump', 'bulge', 'bulges', 'curves up', 'positive y', 'higher y', 'does not touch', "doesn't touch", "doesn't pass through", 'does not pass through', 'without touching', 'without passing', "doesn't reach", 'does not reach', "won't touch", 'pulled toward', 'pulls the curve', 'magnet', 'never touches', 'never reaches'],
              cooccur: [{ window: 2, groups: [['bend', 'curve', 'arc', 'swing', 'bulge', 'rise', 'lean', 'swerve', 'bow'], ['up', 'upward', 'toward', 'higher']] }] },
            { id: 'why-curve', title: 'Why choose a curve', label: 'a curve avoids obstacles or keeps the motion smooth and fast', hint: 'Curves go around things and let the robot keep speed instead of stop-and-turn corners.',
              phrases: ['obstacle', 'obstacles', 'avoid', 'smooth', 'smoother', 'continuous', 'maintain speed', 'keep speed', 'keeps speed', 'without stopping', 'stop and turn', 'stop-and-turn', 'sharp corner', 'sharp corners', 'corners', 'approach angle', 'better angle', 'faster', 'saves time', 'wastes time', 'accelerat', 'decelerat'],
              cooccur: [{ window: 3, groups: [['around', 'over', 'dodge', 'avoid'], ['it', 'something', 'obstacle', 'robot', 'pole', 'structure', 'stuff', 'things', 'in the way', 'blocking']] },
                { window: 2, groups: [['keep', 'maintain', 'hold'], ['speed', 'moving', 'momentum']] }] }
          ],
          disqualifiers: [
            { negatable: true, phrases: ['goes through the control point', 'passes through the control point', 'through the control point', 'reaches the control point', 'touches the control point', 'hits the control point'], feedback: 'A control point shapes the curve like a magnet \u2014 the path bends toward it but never passes through it.' },
            { negatable: true, phrases: ['two lines', 'two straight', 'corner at the control', 'straight to 72', 'straight line to the control'], feedback: 'The result is one smooth arc, not two straight segments meeting at a corner.' }
          ]
        }
      }
    },
    {
      id: 'theory-tuning',
      title: 'Theory: The Tuning Mindset',
      isTheory: true,
      learn: 'Tuning is NOT guessing. It\u2019s systematic:<br><br><strong>1. Start with P only</strong> (I, D, F = 0). Increase kP until the system reaches target but overshoots slightly. The spring is the right stiffness, just missing the damper.<br><strong>2. Add D</strong> to kill overshoot. Increase until the system settles cleanly. You\u2019ve added the shock absorber.<br><strong>3. Check for steady-state error.</strong> If consistently stopping short, friction is winning. Add small kI with an integral cap.<br><strong>4. Add F for constant loads.</strong> Measure hold power, set as kF.<br><br><strong>Golden rule:</strong> Change ONE constant at a time. Observe. If you change two things and it improves, you don\u2019t know which helped. Systematic isolation beats shotgunning.',
      check: {
        question: 'You\'re tuning a PID controller for a lift mechanism that holds a heavy arm. With kP = 0.05, the arm gets close to the target but stops about 8 degrees short and stays there. (1) Name this behaviour (the lesson calls it steady-state error) and say why P alone is stuck. (2) Say which term(s) you would add or adjust — the integral (impatience) and/or feedforward (anti-gravity) — and why, using the analogies. (3) Say why simply cranking kP is risky.',
        type: 'written_answer',
        minWords: 30,
        rubric: {
          minConcepts: 2,
          concepts: [
            { id: 'steady-state', title: 'Steady-state error explained', label: 'steady-state error: at a small error P is too weak to beat gravity/friction', hint: 'Near the target the error is tiny, so kP × error is not enough force to move a heavy arm.',
              phrases: ['steady-state', 'steady state', 'stops short', 'stopping short', 'too weak', 'not enough power', 'not enough force', "can't overcome", 'cannot overcome', 'overcome gravity', 'fight gravity', 'against gravity', 'friction is winning', 'friction wins', 'spring is too weak', 'small error', 'tiny error', 'not enough to lift'] },
            { id: 'integral-feedforward', title: 'Add integral or feedforward', negatable: true, label: 'add the integral (impatience) and/or feedforward (anti-gravity) term', hint: 'The integral term builds up while the error persists; a feedforward term supplies the constant holding force against gravity.',
              phrases: ['integral', 'ki', 'impatience', 'impatient', 'accumulat', 'builds up', 'build up', 'feedforward', 'feed forward', 'feed-forward', 'kf', 'kg', 'anti-gravity', 'anti gravity', 'antigravity', 'holding force', 'constant power', 'baseline', 'constant force'] },
            { id: 'kp-risk', title: 'Raising kP risks oscillation', label: 'raising kP alone risks overshoot and oscillation', hint: 'A stiffer spring may fix the short stop but will overshoot and oscillate.',
              phrases: ['oscillat', 'overshoot', 'unstable', 'too stiff', 'bounce', "don't just", 'dont just', 'risk', 'risks', 'risky', 'crank', 'cranking', 'just raising kp', 'just increasing kp', "shouldn't just", 'back and forth', 'back-and-forth', 'wobble', 'jitter', 'shake'],
              cooccur: [{ window: 2, groups: [['fly', 'swing', 'shoot', 'goes', 'went', 'blow', 'zoom'], ['past', 'beyond', 'by']] }] }
          ],
          disqualifiers: [
            { negatable: true, phrases: ['lower kp', 'lower the kp', 'reduce kp', 'decrease kp', 'spring looser'], feedback: 'Lowering kP makes the pull weaker, and near the target P is already too weak to lift the arm the rest of the way.' },
            { negatable: true, phrases: ['damping will push', 'damper will push', 'add more kd', 'increase kd', 'raise kd', 'more kd'], feedback: 'The derivative term (the damper) only resists motion — it cannot push the arm the rest of the way.' }
          ]
        }
      }
    }
  ];

  var PHASE_4_LESSONS = [
    {
      id: 'why-feedback',
      title: 'Why Timing-Based Control Fails',
      learn: 'In Phase 3, you used sensors for decisions, but driving was still primitive — set a power and hope. This is <strong>open-loop control</strong>.<br><br>Here\'s why it fails in competition: <strong>battery voltage drops</strong> (0.5 power gives 1.2 m/s at full charge, 0.9 m/s at half), <strong>wheels slip</strong> on dusty foam tiles, and <strong>weight changes</strong> when you pick up game elements. The solution is <strong>closed-loop control</strong>: measure where you actually are, compare to where you want to be, and adjust.',
      check: {
        question: 'Your autonomous works perfectly in practice but misses every target at competition. What is the most likely cause?',
        type: 'multiple_choice',
        options: [
          { text: 'The field is a different size at competition', correct: false, explanation: 'FTC fields are standardized. The dimensions are the same everywhere.' },
          { text: 'Battery voltage is different, causing the same motor power to produce different speeds', correct: true, explanation: 'Correct! A fully charged battery gives more voltage than a half-depleted one. Time-based autonomous that worked with a fresh battery overshoots or undershoots with a used one. This is why you need feedback control.' },
          { text: 'The competition Wi-Fi interferes with motor signals', correct: false, explanation: 'Motor signals are wired, not wireless. Wi-Fi only affects the Driver Station connection.' },
          { text: 'The referees started the match too early', correct: false, explanation: 'Match timing is standardized. The issue is with how the robot responds to identical commands under different conditions.' }
        ]
      }
    },
    {
      id: 'encoders',
      title: 'Encoders: Measuring Real Distance',
      learn: 'An <strong>encoder</strong> is a sensor built into a motor that counts "ticks" — tiny increments of rotation. A typical FTC motor has about 537.7 ticks per revolution. If you know your wheel circumference, you can calculate <em>exact</em> distance traveled.<br><br><strong>Important:</strong> Use <code>RUN_WITHOUT_ENCODER</code> mode and implement your own control. The SDK\'s <code>RUN_TO_POSITION</code> has an internal controller you can\'t tune, and it fights with external PID controllers and path following libraries.',
      code: {
        language: 'java',
        snippet: `// Reset encoder to zero
motor.setMode(DcMotor.RunMode.STOP_AND_RESET_ENCODER);
motor.setMode(DcMotor.RunMode.RUN_WITHOUT_ENCODER);

// Read current position
int currentTicks = motor.getCurrentPosition();

// Convert ticks to distance
double TICKS_PER_REV = 537.7;
double WHEEL_DIAMETER_CM = 9.6;
double WHEEL_CIRCUMFERENCE = WHEEL_DIAMETER_CM * Math.PI;
double distanceCM = (currentTicks / TICKS_PER_REV) * WHEEL_CIRCUMFERENCE;`
      },
      check: {
        question: 'Why should you use RUN_WITHOUT_ENCODER instead of RUN_TO_POSITION for path following?',
        type: 'multiple_choice',
        options: [
          { text: 'RUN_TO_POSITION doesn\'t use encoders', correct: false, explanation: 'It does use encoders — it has its own internal controller. The problem is you can\'t tune or control that internal controller.' },
          { text: 'RUN_TO_POSITION has an internal controller that fights with your PID and path following library', correct: true, explanation: 'Correct! RUN_TO_POSITION uses an internal PIDF that you can\'t tune. If you also have your own PID or a path following library commanding motor powers, the two controllers fight each other, causing oscillation and erratic movement.' },
          { text: 'RUN_WITHOUT_ENCODER is faster', correct: false, explanation: 'Speed is the same. The issue is about control — who decides the motor power.' },
          { text: 'Encoders don\'t work in RUN_TO_POSITION mode', correct: false, explanation: 'Encoders work in both modes. The problem is that RUN_TO_POSITION takes over motor control, conflicting with external controllers.' }
        ]
      },
      mentorTip: 'This season, a spindexer used RUN_TO_POSITION combined with a custom PID. The two controllers fought — the motor oscillated wildly. The fix: strip out RUN_TO_POSITION and let the custom PID handle everything.'
    },
    {
      id: 'p-control',
      title: 'P Control: The Simplest Feedback Loop',
      learn: 'Proportional control is beautifully simple: <strong>the farther you are from the target, the harder you push</strong>.<br><br><code>error = target - current</code><br><code>output = kP * error</code><br><br>That\'s it. Far from target = large error = fast correction. Close to target = small error = gentle approach. The constant <code>kP</code> controls how aggressively the system corrects. Too low: never reaches the target. Too high: overshoots and oscillates.',
      code: {
        language: 'java',
        snippet: `double targetCM = 100.0;
double kP = 0.02;

// Inside your loop:
double currentCM = getDistanceTraveled();
double error = targetCM - currentCM;
double power = kP * error;

// Clamp to valid motor range
power = Math.max(-1.0, Math.min(1.0, power));
leftDrive.setPower(power);
rightDrive.setPower(power);

// Check if close enough (within 1cm)
if (Math.abs(error) < 1.0) {
    // Transition to next state
}`
      },
      check: {
        question: 'Your P controller has kP = 5.0 and the error is 20 ticks. What happens?',
        type: 'multiple_choice',
        options: [
          { text: 'The motor runs at exactly 100% power smoothly to the target', correct: false, explanation: 'kP * error = 5.0 * 20 = 100, clamped to 1.0. But when it overshoots, the error becomes negative, slamming the motor to -1.0. It oscillates violently.' },
          { text: 'The motor oscillates violently between full forward and full reverse', correct: true, explanation: 'Correct! Output = 5.0 * 20 = 100, clamped to 1.0. Motor runs full speed, overshoots, error goes negative, output clamps to -1.0, motor reverses full speed, undershoots — repeat forever. kP is WAY too high.' },
          { text: 'The motor barely moves because kP is too high', correct: false, explanation: 'High kP causes too much correction, not too little. The motor will slam to full power.' },
          { text: 'The motor reaches the target and stops perfectly', correct: false, explanation: 'With kP this high, the motor has far too much momentum when it reaches the target and overshoots dramatically.' }
        ]
      }
    },
    {
      id: 'pid-full',
      title: 'PID and PIDF: The Full Toolkit',
      learn: 'When P alone isn\'t enough, add more terms:<br><br><strong>I (Integral)</strong> — accumulates error over time. If P leaves you 5\u00b0 short because friction is too strong, I slowly builds up extra force to push through. Think of it as <em>impatience</em>.<br><br><strong>D (Derivative)</strong> — reacts to how fast the error is changing. If you\'re approaching the target quickly, D applies a braking force. Think of it as <em>looking ahead</em>.<br><br><strong>F (Feedforward)</strong> — a constant output for systems fighting gravity. If an arm needs 0.15 power just to hold position, kF provides that baseline.',
      code: {
        language: 'java',
        snippet: `// Full PIDF calculation
double error = target - current;
integralSum += error * loopTime;
double derivative = (error - lastError) / loopTime;

double output = (kP * error)
              + (kI * integralSum)
              + (kD * derivative)
              + kF;

lastError = error;

// TUNING ORDER:
// 1. Set kI, kD, kF to 0. Start with pure P.
// 2. Increase kP until it reaches target but overshoots slightly.
// 3. Add kD to dampen overshoot.
// 4. If steady-state error remains, add small kI.
// 5. If fighting gravity, add kF.`
      },
      check: {
        question: 'Your arm stops 5 degrees short of target because friction is too strong for P alone. Which term fixes this?',
        type: 'multiple_choice',
        options: [
          { text: 'Increase kP more', correct: false, explanation: 'More kP might help but also risks oscillation. The correct tool for steady-state error is the I term.' },
          { text: 'Add kD (Derivative)', correct: false, explanation: 'D provides braking, not extra pushing force. It would actually make the arm stop even shorter.' },
          { text: 'Add kI (Integral)', correct: true, explanation: 'Correct! The I term accumulates the small error over time, gradually building up enough extra force to push past friction. It\'s specifically designed for steady-state error where P alone isn\'t enough.' },
          { text: 'Add kF (Feedforward)', correct: false, explanation: 'Feedforward is for constant forces like gravity, not friction-based steady-state error. If the arm needs to hold against gravity, kF helps. For pushing past friction to reach a target, kI is the answer.' }
        ]
      },
      mentorTip: 'This season, a shooter\'s kP was ~50x too high, causing the motor to slam between +1.0 and -1.0 every cycle. The fix wasn\'t "add more D" — it was to reduce kP by 50x first, then tune from a sane baseline.'
    },
    {
      id: 'odometry',
      title: 'Odometry: Knowing Where You Are',
      learn: 'PID controls one axis. But autonomous needs your robot\'s full <strong>pose</strong> — its (x, y) position and heading on the field. Drive wheel encoders can estimate this, but wheel slip ruins accuracy.<br><br><strong>Dead wheels</strong> (odometry pods) solve this: unpowered wheels with encoders that roll freely on the ground. Because they\'re not driven, they don\'t slip. Two parallel wheels measure forward/backward and turning. One perpendicular wheel measures strafing. Together they track your pose every loop cycle.<br><br>Pedro Pathing calls this part the <strong>localizer</strong> — a goBILDA Pinpoint, a SparkFun OTOS, an OctoQuad or plain two- or three-wheel pods — and the follower reads its pose every loop.',
      check: {
        question: 'Why are dead wheels more accurate than drive wheel encoders for position tracking?',
        type: 'multiple_choice',
        options: [
          { text: 'Dead wheels have higher resolution encoders', correct: false, explanation: 'Resolution depends on the encoder model, not whether the wheel is driven. The key difference is about slip.' },
          { text: 'Dead wheels don\'t slip because they\'re not powered — drive wheels slip under acceleration', correct: true, explanation: 'Correct! Drive wheels slip when accelerating, decelerating, turning, or on dusty tiles. Dead wheels just roll freely, tracking actual ground movement without any slip from motor torque.' },
          { text: 'Dead wheels are connected directly to the Control Hub', correct: false, explanation: 'Both dead wheels and drive motors connect through the same encoder ports. The advantage is mechanical, not electrical.' },
          { text: 'The FTC SDK processes dead wheel data faster', correct: false, explanation: 'The SDK reads all encoders at the same rate. Dead wheels are more accurate because of the physics of unpowered rolling contact.' }
        ]
      }
    },
    {
      id: 'pedro-pathing',
      title: 'Pedro Pathing 3: Poses and Paths',
      learn: 'Pedro Pathing follows smooth <strong>Bezier</strong> paths instead of jerky "drive forward, turn, drive forward" sequences. It has its own coordinate system: <strong>inches</strong>, origin at the <strong>bottom-left</strong> corner of the field, +x to the right, +y up the field, and heading <strong>0 = facing +x</strong>, counter-clockwise positive.<br><br>A <strong>PoseFactory</strong> makes every pose for a class and decides whether headings are in degrees or radians: <code>p.of(x, y, heading)</code>. Paths come from the static <code>Paths</code> helpers: <code>line(a, b)</code> is a straight line, <code>curve(a, control…, b)</code> is a curve pulled toward its control poses without ever passing through them (<code>through()</code> exists for points the robot must visit). Chain a <strong>heading interpolation</strong> onto the path: <code>.linear(a, b)</code> turns the robot smoothly from a\'s heading to b\'s, <code>.constant(pose)</code> holds one heading, <code>.tangent()</code> faces along the path (the default if you chain nothing), <code>.facingPoint(pose)</code> keeps looking at one spot. <code>path(p1, p2)</code> joins paths together.<br><br>Each path lives in its own method that returns a <code>Path</code>. The <strong>Follower</strong> — drivetrain + localizer + the Foresight algorithm — comes from <code>Constants.create(hardwareMap)</code>, the class your tuning fills in.',
      code: {
        language: 'java',
        snippet: `import static com.pedropathing.api.Paths.*;   // line(), curve(), path()

// One factory per class decides the heading unit for every pose
private final PoseFactory p = PoseFactory.degrees();

// x, y in inches from the bottom-left corner; heading 0 = +x, counter-clockwise
private final Pose startPose   = p.of(24, 12, 90);
private final Pose scorePose   = p.of(48, 72, 135);
private final Pose controlPose = p.of(45, 60, 0);   // shapes the curve, never visited
private final Pose pickupPose  = p.of(21, 75, 180);

// Straight line; the heading turns smoothly from 90 to 135 on the way
private Path toScore() {
    return line(startPose, scorePose).linear(startPose, scorePose);
}

// Curve pulled toward controlPose
private Path toPickup() {
    return curve(scorePose, controlPose, pickupPose).linear(scorePose, pickupPose);
}`
      },
      check: {
        question: 'What does the control pose in curve(start, control, end) do?',
        type: 'multiple_choice',
        options: [
          { text: 'The robot drives to the control pose, stops, then continues to the end', correct: false, explanation: 'The robot never passes through a control pose. It only influences the shape of the curve.' },
          { text: 'It "pulls" the path into a smooth arc without the robot actually passing through it', correct: true, explanation: 'Correct! Control poses act like magnets that bend the path into a curve. The robot follows the smooth arc but never visits the control pose itself. This creates natural, flowing movement.' },
          { text: 'It sets the speed of the robot at that point', correct: false, explanation: 'Speed comes from the Foresight algorithm and its constraints, not from control poses. Control poses only affect the shape of the path.' },
          { text: 'It tells the robot which direction to face', correct: false, explanation: 'Heading comes from the interpolation you chain onto the path — .linear(), .constant() or .tangent() — not from control poses. Control poses only affect the spatial curve.' }
        ]
      }
    },
    {
      id: 'follower-rules',
      title: 'Following a Path',
      learn: 'Pedro 3 follows paths through <strong>Ivy</strong>, its command library. You need three lines of it here (Advanced 1 covers the rest): <code>Scheduler.reset()</code> in <code>init()</code>, <code>schedule(follow(follower, path))</code> in <code>start()</code>, and <code>Scheduler.execute()</code> next to <code>follower.update()</code> in <code>loop()</code>. The <code>follow()</code> command finishes on its own when the follower stops tracking the path, so the next command in a sequence starts right after it.<br><br>These rules will save you hours of debugging:<br><br><strong>1.</strong> Call <code>follower.update()</code> exactly <strong>once</strong> per loop. Not zero, not twice. A double update doubles every correction, causing oscillation.<br><strong>2.</strong> Call <code>Scheduler.execute()</code> once per loop too — commands only advance when it runs.<br><strong>3.</strong> Call <code>Scheduler.reset()</code> in <code>init()</code>. The scheduler is static, so commands from the last OpMode would otherwise carry over.<br><strong>4.</strong> Call <code>follower.setPose(startPose)</code> before START, and make sure it matches where the robot really sits.<br><strong>5.</strong> Never call <code>follower.manual()</code> or set drive powers while a path is running — it fights the follower.<br><strong>6.</strong> Chain a heading interpolation onto every path, or the robot faces along the path (tangent) whether you meant it or not.',
      code: {
        language: 'java',
        snippet: `import com.pedropathing.follower.Follower;
import com.pedropathing.ivy.Scheduler;
import org.firstinspires.ftc.teamcode.pedro.Constants;

import static com.pedropathing.ivy.Scheduler.schedule;
import static com.pedropathing.ivy.pedro.PedroCommands.follow;

@Autonomous
public class ExampleAuto extends OpMode {
    private Follower follower;
    // poses and path methods from the previous lesson go here

    @Override
    public void init() {
        Scheduler.reset();                        // rule 3
        follower = Constants.create(hardwareMap);
        follower.setPose(startPose);              // rule 4
    }

    @Override
    public void start() {
        schedule(follow(follower, toScore()));
    }

    @Override
    public void loop() {
        follower.update();                        // rule 1: once
        Scheduler.execute();                      // rule 2: once

        telemetry.addData("X", follower.pose().x());
        telemetry.addData("Y", follower.pose().y());
        telemetry.addData("Heading", Math.toDegrees(follower.pose().heading()));
        telemetry.addData("Mode", follower.mode());
    }
}`
      },
      check: {
        question: 'Your path following is erratic — the robot overshoots every waypoint. You check and find follower.update() is called in your loop AND inside your Robot class\'s update(). What\'s the fix?',
        type: 'multiple_choice',
        options: [
          { text: 'Add more kD to compensate for the extra updates', correct: false, explanation: 'Adding D treats the symptom, not the cause. The root problem is double-updating.' },
          { text: 'Remove one of the two update() calls so it runs exactly once per loop', correct: true, explanation: 'Correct! Two update() calls means double PID correction every cycle, which is equivalent to doubling all your PID constants. Remove the duplicate so the follower updates exactly once.' },
          { text: 'Reduce the loop speed to 25 Hz', correct: false, explanation: 'Slowing the loop doesn\'t fix the double-update problem — it just makes it oscillate more slowly.' },
          { text: 'Increase the path tolerance', correct: false, explanation: 'Larger tolerance would make it less precise, but the oscillation from double-updating would still happen.' }
        ]
      },
      mentorTip: 'This season, the robot kept colliding with walls during path following. Everyone blamed the library. The root cause was a feedforward gain in Constants.java set ~40x too high. Lesson: when path following fails, check your constants before blaming the library.'
    },
    {
      id: 'tuning-process',
      title: 'Tuning with AutoTune',
      learn: 'Don\'t guess, and don\'t hand-tune PIDs. Pedro 3 tunes itself through <strong>AutoTune</strong>, a web page the robot hosts: connect to the robot\'s WiFi and open <code>http://192.168.43.1:10158</code>. Run its procedures in this order and paste each generated block into <code>Constants.java</code>:<br><br><strong>1. Drivetrain.</strong> Enter the four motor names; the tuner spins each wheel and you confirm its direction. Paste the <code>MecanumConfig</code>.<br><strong>2. Localization.</strong> Push the robot forward, strafe it left, spin it 180 degrees; the tuner works out pod directions and offsets. Paste the <code>PinpointConfig</code> (or your localizer\'s), then run the Odometry Test: the robot drives forward, left and counter-clockwise by itself and reports whether x, y and heading each moved the right way. If it fails, the Localization Test shows which move is wrong: driving forward must increase x, strafing left must increase y.<br><strong>3. Foresight.</strong> The path-following algorithm measures its own top speeds, decelerations, braking and correction gains. Paste the <code>ForesightConfig</code>.<br><strong>4. Tests.</strong> Line Test (48 in out and back), then Curved Test. Fix localization before touching any Foresight value.<br><strong>5. Consistency.</strong> Run your own path 5 times. Same spots every time = success.<br><br>If one path needs to be gentler than the rest, don\'t retune: override a constant for that path only, for example <code>line(a, b).linear(a, b).with(Constants.foresightConfig.maxPathSpeed.at(0.8))</code>. Every other path keeps the values in <code>Constants.java</code>.',
      code: {
        language: 'java',
        snippet: `// Constants.java — filled in by AutoTune, read by every OpMode
public class Constants {
    public static MecanumConfig drivetrainConfig = new MecanumConfig(c -> {
        c.frontLeftName.set("lf");
        c.backLeftName.set("lr");
        c.frontRightName.set("rf");
        c.backRightName.set("rr");
        c.frontLeftDirection.set(DcMotorSimple.Direction.REVERSE);
        c.backLeftDirection.set(DcMotorSimple.Direction.REVERSE);
        c.frontRightDirection.set(DcMotorSimple.Direction.FORWARD);
        c.backRightDirection.set(DcMotorSimple.Direction.FORWARD);
    });

    public static PinpointConfig localizerConfig = new PinpointConfig(c -> {
        c.name.set("pinpoint");
        c.xPodOffset.set(2.187);      // inches, from the AutoTune offsets step
        c.yPodOffset.set(-4.572);
        c.xPodDirection.set(GoBildaPinpointDriver.EncoderDirection.FORWARD);
        c.yPodDirection.set(GoBildaPinpointDriver.EncoderDirection.FORWARD);
    });

    public static ForesightConfig foresightConfig = new ForesightConfig(c -> {
        // pasted from the Foresight tuner: velocities, decelerations, gains
    });

    public static Follower create(HardwareMap h) {
        return new Follower(
            new PinpointLocalizer(h, localizerConfig),
            new Mecanum(h, drivetrainConfig),
            new Foresight(foresightConfig)
        );
    }
}`
      },
      check: {
        question: 'Your robot follows paths but drifts slightly left over long distances. What should you check FIRST?',
        type: 'multiple_choice',
        options: [
          { text: 'The Foresight heading gain', correct: false, explanation: 'Foresight is step 3. The most common cause of consistent drift is the localizer, not the algorithm — tune Foresight only once localization is right.' },
          { text: 'Localization — run the Localization Test and check the pod directions and offsets', correct: true, explanation: 'Correct! Consistent drift in one direction usually means the localizer is lying: a reversed pod direction, a wrong offset, or swapped pods. Even a small offset error compounds over long paths. Fix localization first, then re-run the Foresight tuner.' },
          { text: 'Motor directions', correct: false, explanation: 'Wrong motor directions cause obvious problems (spinning in circles, driving off in the wrong direction), not subtle drift.' },
          { text: 'Battery voltage', correct: false, explanation: 'Low battery causes slower movement, not directional drift. Consistent left drift points to a localization issue.' }
        ]
      }
    }
  ];

  /* ── Phase 5 Theory Lessons (written-answer checks, rendered before code lessons) ── */
  var PHASE_5_THEORY = [
    {
      id: 'theory-scientific-debugging',
      title: 'Theory: Debugging IS the Scientific Method',
      isTheory: true,
      learn: 'Random mutation debugging \u2014 changing things randomly until it works \u2014 is like a scientist randomly mixing chemicals. Even when it accidentally works, you don\u2019t know why, so the same bug class reappears.<br><br>The scientific method for debugging: <strong>1. Observe</strong> (what exactly happens \u2014 not "it doesn\u2019t work"), <strong>2. Hypothesize</strong> (list at least 3 possible causes before touching code), <strong>3. Predict & Test</strong> (test each hypothesis WITHOUT changing code \u2014 use telemetry), <strong>4. Isolate</strong> (narrow down by eliminating hypotheses), <strong>5. Fix</strong> (ONE change for the confirmed cause), <strong>6. Verify</strong> (confirm fix works AND nothing else broke).',
      check: {
        question: 'Your robot\'s arm motor doesn\'t move when you press the A button. List three meaningfully different hypotheses \u2014 for example one about hardware/wiring, one about configuration (Hardware Map names), and one about the gamepad/input \u2014 and for each, describe one test you could perform WITHOUT changing code to confirm or eliminate it.',
        type: 'written_answer',
        minWords: 40,
        rubric: {
          minConcepts: 3,
          concepts: [
            { id: 'hardware', title: 'A hardware or wiring guess', negatable: true, label: 'a hardware or wiring hypothesis', hint: 'Could the motor, its cable, or the hub port be the problem?',
              phrases: ['wiring', 'wire', 'wires', 'cable', 'cables', 'port', 'unplugged', 'plugged', 'motor is dead', 'motor itself', 'burned', 'burnt', 'hardware problem', 'hardware issue', 'hardware fault', 'the hub', 'control hub', 'expansion hub', 'hub port', 'power', 'battery', 'loose connection', 'connector'] },
            { id: 'config', title: 'A configuration name guess', label: 'a configuration hypothesis (Hardware Map name mismatch)', hint: 'Does the name in the code match the robot configuration on the Driver Hub?',
              phrases: ['config', 'configuration', 'hardware map', 'hardwaremap', 'name', 'named', 'names', 'mismatch', 'robot controller'] },
            { id: 'input', title: 'A gamepad or input guess', label: 'an input hypothesis (gamepad not paired / wrong button)', hint: 'Is the gamepad registered as the right driver, and is the button press reaching the code?',
              phrases: ['gamepad', 'controller', 'paired', 'pair', 'start a', 'start + a', 'button mapping', 'wrong button', 'input', 'joystick', 'registered'] },
            { id: 'tests', title: 'Tests without code changes', label: 'tests that need no code change', hint: 'Swap a port, run the motor from the configuration screen, compare names, watch the gamepad indicator or telemetry.',
              phrases: ['swap', 'swapping', 'config screen', 'configuration screen', 'test the motor', 'run it from', 'run the motor', 'check the name', 'compare the name', 'compare', 'read the', 'press start', 'indicator', 'icon', 'telemetry', 'check the', 'look at', 'watch', 'plug into', 'try a different', 'test screen', 'without touching the code', 'without changing code'] }
          ],
          disqualifiers: [
            { negatable: true, phrases: ['change the code to', 'change the code so', 'change the code until', 'change the code and', 'edit the code to', 'edit the code so', 'edit the code and', 'editing the code', 'modify the code to', 'add a print', 'change the button to', 'rewrite the code', 'rewrite the whole', 'redeploy', 'add a print statement'], feedback: 'The tests must work without changing code \u2014 use the configuration screen, telemetry, port swaps and the gamepad indicator instead.' }
          ]
        }
      }
    },
    {
      id: 'theory-bug-taxonomy',
      title: 'Theory: The Taxonomy of Bugs',
      isTheory: true,
      learn: 'Not all bugs are the same. The <strong>category</strong> tells you where to look:<br><br><strong>Configuration bugs</strong> \u2014 code is correct but references wrong things. Hardware Map mismatches, wrong motor direction. Cause immediate crashes or obvious wrong behavior. Easiest to find.<br><br><strong>Logic bugs</strong> \u2014 code doesn\u2019t crash but does the wrong thing. Wrong state transitions, bad PID constants, wrong comparisons. No error message \u2014 code does exactly what you told it, which isn\u2019t what you wanted.<br><br><strong>Timing bugs</strong> \u2014 works sometimes, not always. Race conditions, wrong ordering, sensors checked before stabilizing. Hardest because they\u2019re intermittent.<br><br><strong>Integration bugs</strong> \u2014 two pieces work alone but break together. Two controllers fighting over one motor, double update() calls. Only appear when the full system is assembled.',
      check: {
        question: 'Your autonomous works perfectly 8 out of 10 times, but occasionally the robot stops mid-path and doesn\'t continue. (1) Name the bug category from this lesson (configuration, logic, timing or integration) that fits best. (2) Explain what about "8 out of 10" points to that category. (3) Describe a debugging approach suited to it.',
        type: 'written_answer',
        minWords: 30,
        rubric: {
          minConcepts: 2,
          concepts: [
            { id: 'category', title: 'Timing or integration bug', negatable: true, label: 'a timing (intermittent) or integration bug', hint: 'Bugs that appear only some of the time are timing bugs; two parts fighting is an integration bug.',
              phrases: ['timing', 'intermittent', 'race condition', 'race', 'non-deterministic', 'nondeterministic', 'not deterministic', 'integration'] },
            { id: 'reasoning', title: 'It fails only sometimes', label: 'it only fails sometimes, so something varies between runs', hint: 'A bug that is not reproducible every run depends on something that changes — timing, sensor noise, loop speed.',
              phrases: ["isn't reproducible", 'not reproducible', "doesn't happen every", 'not every time', 'only sometimes', 'varies between runs', 'something that varies', 'depends on', 'works sometimes', 'sometimes works', 'most of the time', '8 out of 10', '8/10', 'not consistent', 'inconsistent', 'random', 'sometimes fails', 'occasionally'],
              cooccur: [{ window: 4, groups: [['different', 'change', 'vary', 'differ'], ['between runs', 'run to run', 'each run', 'every run', 'each time', 'every time', 'each drive', 'each match', 'every match']] },
                { window: 3, groups: [['only'], ['sometimes', 'occasionally', 'once in a while', 'now and then', 'some runs']] }] },
            { id: 'approach', title: 'Log and compare runs', negatable: true, label: 'log/telemetry every loop and compare good and bad runs', hint: 'Record state transitions and sensor values each loop so you can see what was different when it failed.',
              phrases: ['log', 'logging', 'telemetry', 'record', 'compare a good run', 'compare', 'reproduce', 'capture', 'isbusy', 'timeout', 'state transition', 'state transitions', 'watch', 'every loop', 'each loop'] }
          ],
          disqualifiers: [
            { negatable: true, phrases: ['is a logic bug', "it's a logic bug", 'probably a logic bug', 'must be a logic bug', 'is a configuration bug', "it's a configuration bug", 'is a config bug', "it's a config bug"], feedback: 'Logic and configuration bugs fail the same way every run; an 8-of-10 failure points to a timing (or integration) bug.' },
            { negatable: true, phrases: ['compile error', 'syntax error', 'rebuild the code', 'rebuild it'], feedback: 'Code that compiles and runs 8 of 10 times has no compile error — this is a runtime, timing-type bug.' }
          ]
        }
      }
    },
    {
      id: 'theory-root-cause',
      title: 'Theory: Root Cause vs Symptom',
      isTheory: true,
      learn: 'The most important debugging skill: distinguish between <strong>symptom</strong> (what you see) and <strong>root cause</strong> (why it happens).<br><br><strong>Example:</strong> Robot overshoots scoring position by 6 inches. Tempting fix: reduce target by 6 inches. Why this is wrong: tomorrow with a different battery, it overshoots by 4 inches \u2014 your offset is now wrong. Root cause: kP is too high. Real fix: tune kP properly.<br><br><strong>The "5 Whys" technique:</strong> Keep asking "why?" until you reach the actual cause. Why did it overshoot? Going too fast near target. Why? High motor power. Why? kP \u00d7 error still produces high output at small errors. Why? kP is too large. Fix at level 4, not level 1.',
      check: {
        question: 'A team notices their robot\'s intake motor sometimes doesn\'t respond to button presses. They "fix" it by adding a 200ms sleep() after each button check to "give the motor time to respond." (1) Explain why this is a symptom fix — what does the sleep actually change, and what does it not explain? (2) Name a side effect of the sleep. (3) Name at least one likely root cause and how you would investigate it.',
        type: 'written_answer',
        minWords: 30,
        rubric: {
          minConcepts: 3,
          concepts: [
            { id: 'masks', title: 'The sleep only hides it', label: 'the sleep masks the symptom without explaining the cause', hint: 'The motor still fails for the same underlying reason; the sleep just changes the timing so it shows less.',
              phrases: ['mask', 'masks', 'hides', 'hide', 'hidden', 'symptom', "doesn't explain", 'does not explain', 'still fails', 'still happens', 'same reason', 'underlying', 'covers up', 'papers over', 'band-aid', 'bandaid', "doesn't fix", 'come back'],
              cooccur: [{ window: 3, groups: [['nobody', 'no one', 'nothing', "doesn't", "don't", 'never', 'not', 'no'], ['why', 'explain', 'figure out', 'find out']] }] },
            { id: 'side-effect', title: 'Everything else gets laggy', negatable: true, label: 'sleep stalls the loop and makes everything laggy', hint: 'A 200 ms sleep blocks the whole control loop, so every other control feels slow.',
              phrases: ['slow', 'slower', 'lag', 'laggy', 'stall', 'stalls', 'blocks', 'blocking', 'loop time', 'freezes', 'delay', 'delays', 'unresponsive', 'sluggish', 'jerky', 'pause', 'other controls', 'whole loop', 'loop slower'] },
            { id: 'root-cause', title: 'A likely root cause', negatable: true, label: 'a plausible root cause: power overwritten elsewhere, missed short presses, loop timing, wiring/config', hint: 'Look for two places setting the motor power, a loop too slow to catch short presses, or a wiring/config issue.',
              phrases: ['overwrit', 'overrid', 'two places', 'set twice', 'somewhere else', 'later in the loop', 'another', 'loop is too slow', 'loop too slow', 'short press', 'debounce', 'wiring', 'config', 'state machine', 'reset', 'conflict', 'fighting'],
              cooccur: [{ window: 6, groups: [['loop'], ['miss', 'catch', 'too slow']] }] },
            { id: 'investigate', title: 'How you would investigate', negatable: true, label: 'investigate with telemetry/logging of the button and motor power', hint: 'Show the button state and the motor power each loop so you can see what happens on a missed press.',
              phrases: ['telemetry', 'log', 'logging', 'print', 'watch', 'trace', 'look for', 'search', 'investigate', 'check whether', 'check if', 'check for', 'see what', 'find out'] }
          ],
          disqualifiers: [
            { negatable: true, phrases: ['is a root cause fix', 'is a real fix', 'problem is solved', 'just needs time', 'needs more time', 'use 500', 'not enough time', 'needs time to respond', 'longer sleep', 'more sleep', '500 ms', '500ms'], feedback: 'A longer sleep is still a symptom fix — the motor does not need "time to respond"; something else is dropping the command.' }
          ]
        }
      }
    },
    {
      id: 'theory-triage',
      title: 'Theory: Competition Triage',
      isTheory: true,
      learn: 'At competition, you have 5 minutes to diagnose and fix. Most failures have simple causes \u2014 start simple, work up.<br><br><strong>30-second checks:</strong> Connected? Correct OpMode? Init AND Start pressed? Cables seated?<br><strong>2-minute checks:</strong> Read error message. Hardware Map error? NullPointerException? What state is telemetry showing?<br><strong>5-minute checks:</strong> Add telemetry to broken method. Check motor directions. Check sensor values. Verify update() calls.<br><strong>Nuclear option:</strong> Revert to working code. Disable broken subsystem. Use backup autonomous.<br><br><strong>Most important rule:</strong> Always have a backup autonomous. Dead-simple drive-forward-and-park. Zero sensors, zero path following. If everything fails, this gets parking points. Something beats nothing.',
      check: {
        question: 'You\'re at competition. Your autonomous was working perfectly during practice matches, but in your first qualification match, the robot initializes and then does nothing when Start is pressed. You have 4 minutes until your next match. Walk through your diagnostic process step by step \u2014 what do you check first, second, and third? What\'s your fallback plan if you can\'t find the bug in time?',
        type: 'written_answer',
        minWords: 40,
        graded: false   // reflection: there are many valid triage orders \u2014 kept for the mentor, never scored
      }
    }
  ];

  /* ══════════════════════════════════════════════════════════════════════════
     PHASE 5 LESSON CONTENT — "Make It Robust"
     ══════════════════════════════════════════════════════════════════════ */
  var PHASE_5_LESSONS = [
    {
      id: 'debugging-mindset',
      title: 'The Debugging Mindset',
      learn: 'The biggest mistake in debugging is <strong>random mutation</strong> — changing things randomly and re-running until it works. Even when it accidentally works, you don\'t know <em>why</em>, so the same class of bug appears again.<br><br>The process: <strong>1. Observe</strong> (what exactly happens — not "it doesn\'t work"), <strong>2. Hypothesize</strong> (list at least 3 possible causes before touching code), <strong>3. Test</strong> (confirm or eliminate hypotheses without changing code — use telemetry), <strong>4. Fix</strong> (one change at a time), <strong>5. Verify</strong> (confirm the fix works and didn\'t break anything else).',
      check: {
        question: 'Your arm motor isn\'t moving. What should you do FIRST?',
        type: 'multiple_choice',
        options: [
          { text: 'Change the motor power value and re-run', correct: false, explanation: 'That\'s random mutation. You don\'t know if the problem is power, wiring, configuration, or code logic.' },
          { text: 'Observe exactly what happens, then list at least 3 possible causes before touching any code', correct: true, explanation: 'Correct! Does the motor make noise but not move (mechanical jam)? Is there zero response (wiring or config)? Does telemetry show power being set (code is fine, hardware issue)? Listing hypotheses before changing code saves hours.' },
          { text: 'Rewrite the entire subsystem from scratch', correct: false, explanation: 'Nuclear option. You\'d throw away working code and likely introduce new bugs. Diagnose first.' },
          { text: 'Ask your mentor to fix it', correct: false, explanation: 'Your mentor will ask you the same diagnostic questions. Learn to answer them yourself — that\'s what this phase is about.' }
        ]
      }
    },
    {
      id: 'observability',
      title: 'Building Observability',
      learn: '<strong>If you can\'t see it, you can\'t fix it.</strong> A robot without telemetry is like debugging code without print statements — you\'re flying blind. Every subsystem, every state machine, every sensor reading should be visible.<br><br>Key things to always display: current state machine state, motor powers being sent, sensor values, loop time (if above 50ms something is blocking your loop), and encoder positions.',
      code: {
        language: 'java',
        snippet: `// BAD: Generic, unhelpful
telemetry.addData("Status", "Running");

// GOOD: Specific, actionable
telemetry.addData("Auto State", currentPhase);
telemetry.addData("Drive | L/R Power", "%.2f / %.2f",
    leftPower, rightPower);
telemetry.addData("Pose | X, Y, H", "%.1f, %.1f, %.1f",
    pose.x(), pose.y(),
    Math.toDegrees(pose.heading()));
telemetry.addData("Intake State", intake.getCurrentState());
telemetry.addData("Loop Time (ms)", "%.1f",
    loopTimer.milliseconds());`
      },
      check: {
        question: 'Your autonomous gets stuck and you see "Auto State: DRIVE_FORWARD" frozen on telemetry. What does this tell you?',
        type: 'multiple_choice',
        options: [
          { text: 'The telemetry is broken', correct: false, explanation: 'If telemetry were broken, you\'d see nothing at all. The fact that it shows a frozen state means telemetry is working fine.' },
          { text: 'The state machine is stuck in DRIVE_FORWARD — the transition condition is never being met', correct: true, explanation: 'Correct! The state machine checks a condition to transition out of DRIVE_FORWARD (like a distance threshold). That condition is never true — maybe the sensor is disconnected, the threshold is wrong, or the robot isn\'t actually moving. Next step: add telemetry for the sensor value and motor powers inside that state.' },
          { text: 'The robot\'s Wi-Fi disconnected', correct: false, explanation: 'If Wi-Fi disconnected, the Driver Station would show a disconnect warning, not frozen telemetry.' },
          { text: 'The loop stopped running', correct: false, explanation: 'If the loop stopped, telemetry would stop updating entirely. A frozen state value means the loop IS running but the state isn\'t changing.' }
        ]
      }
    },
    {
      id: 'bug-silent-return',
      title: 'Bug Pattern: The Silent Return',
      learn: '<strong>Symptom:</strong> A method is called but nothing happens. No crash, no error, just... nothing.<br><br><strong>Root cause:</strong> A guard condition at the top of the method returns early before the actual logic runs. If the subsystem is in <em>any</em> state other than what the guard expects, the method silently does nothing.<br><br><strong>How to spot it:</strong> Add telemetry at the entry point of every important method. If the method is called but telemetry after the guard never appears, you\'ve found your ghost.',
      code: {
        language: 'java',
        snippet: `public void rotateTo(double targetAngle) {
    // This guard silently kills the method!
    if (currentState != SpindexerState.IDLE) return;

    // This code NEVER runs if state isn't IDLE
    spinMotor.setTargetPosition(targetAngle);
    spinMotor.setPower(0.5);
}

// FIX: Add logging to see when the guard triggers
public void rotateTo(double targetAngle) {
    if (currentState != SpindexerState.IDLE) {
        telemetry.addData("WARNING",
            "rotateTo blocked — state is " + currentState);
        return;
    }
    spinMotor.setTargetPosition(targetAngle);
    spinMotor.setPower(0.5);
}`
      },
      check: {
        question: 'You call spindexer.rotateTo(90) but nothing happens. Telemetry shows "WARNING: rotateTo blocked — state is INTAKE". What\'s the fix?',
        type: 'multiple_choice',
        options: [
          { text: 'Remove the guard condition entirely', correct: false, explanation: 'The guard might exist for a good reason (safety). Removing it could cause the motor to rotate while intaking, which might jam.' },
          { text: 'Make sure the spindexer is set to IDLE before calling rotateTo()', correct: true, explanation: 'Correct! The calling code needs to transition the spindexer to IDLE first, then call rotateTo(). The guard is protecting the mechanism — the fix is in the caller, not the guard.' },
          { text: 'Change the guard to check for INTAKE instead of IDLE', correct: false, explanation: 'That would let rotation happen during intake, which is probably dangerous. The guard logic is correct — the calling sequence is wrong.' },
          { text: 'Add a sleep(500) before the call', correct: false, explanation: 'Sleeping doesn\'t change the state. The spindexer will still be in INTAKE after the sleep.' }
        ]
      }
    },
    {
      id: 'bug-double-update',
      title: 'Bug Pattern: The Double Update',
      learn: '<strong>Symptom:</strong> Path following is erratic. Robot overshoots, oscillates, or moves at double speed.<br><br><strong>Root cause:</strong> <code>follower.update()</code> is called twice per loop — once directly and once inside a method like <code>robot.update()</code>. Each call calculates motor powers, so two calls means double correction — equivalent to doubling all PID constants.<br><br><strong>How to spot it:</strong> Search your ENTIRE codebase for every <code>.update()</code> call. If any subsystem is updated in more than one place, that\'s your bug.',
      check: {
        question: 'Your robot oscillates wildly during path following. You search the codebase and find follower.update() in two places. What do you do?',
        type: 'multiple_choice',
        options: [
          { text: 'Reduce all PID constants by half to compensate', correct: false, explanation: 'That treats the symptom, not the cause. You\'d have to remember this hack forever, and it breaks if you ever fix the real problem.' },
          { text: 'Remove one of the two update() calls', correct: true, explanation: 'Correct! The follower should be updated exactly once per loop cycle. Remove the duplicate. If it\'s inside robot.update(), either remove it there or remove the direct call — but never both.' },
          { text: 'Add a boolean flag to skip every other update', correct: false, explanation: 'Creative but wrong. You\'d be running at half the update rate, which introduces its own control problems. Just remove the duplicate.' },
          { text: 'Switch to a different path following library', correct: false, explanation: 'The library is fine. The bug is in how you\'re calling it. Switching libraries would just move the problem.' }
        ]
      },
      mentorTip: 'Use your IDE\'s "Find All References" feature on update(). If it shows up in more than one place for the same subsystem, you\'ve found trouble.'
    },
    {
      id: 'bug-kp-catastrophe',
      title: 'Bug Pattern: The kP Catastrophe',
      learn: '<strong>Symptom:</strong> Motor slams to full power, oscillates violently between +1.0 and -1.0, or vibrates audibly.<br><br><strong>Root cause:</strong> kP is orders of magnitude too high. A kP of 50 when the correct value is ~1.0 means any small error (even 2 ticks) produces output greater than 1.0, saturating the motor at maximum power every single cycle.<br><br><strong>The fix:</strong> Start with a very small kP and increase gradually. If a motor is oscillating between extremes, kP is too high. If it barely moves, kP is too low.',
      code: {
        language: 'java',
        snippet: `// kP = 50 (WAY too high, should be ~1.0)
// Error of 20 ticks:
//   output = 50 * 20 = 1000 → clamped to 1.0
//   Motor runs full speed, overshoots
//   New error = -15 ticks:
//   output = 50 * -15 = -750 → clamped to -1.0
//   Motor reverses full speed, undershoots
//   Repeat forever!

// FIX: Start small, increase gradually
double kP = 0.01; // Start here
// Test → too slow? Try 0.05
// Test → reaches target but overshoots? Add kD
// Test → perfect? Done.`
      },
      check: {
        question: 'A motor vibrates audibly and telemetry shows power alternating between 1.0 and -1.0 every cycle. What\'s wrong?',
        type: 'multiple_choice',
        options: [
          { text: 'The motor is physically damaged', correct: false, explanation: 'Physical damage causes grinding or no movement. Rapid alternation between full forward and reverse is a control problem.' },
          { text: 'kP is far too high, causing the controller to overcorrect every cycle', correct: true, explanation: 'Correct! Any error, no matter how small, produces max output. The motor overshoots, reverses, overshoots again. The fix: reduce kP dramatically (often by 10-50x) and tune up gradually from a stable baseline.' },
          { text: 'The encoder is reading backwards', correct: false, explanation: 'A reversed encoder would cause the motor to run away in one direction, not oscillate between two directions.' },
          { text: 'kD is too low', correct: false, explanation: 'Adding D to an already-unstable system can help, but the root cause is kP being too high. Fix kP first, then tune D.' }
        ]
      }
    },
    {
      id: 'diagnostic-checklist',
      title: 'The Diagnostic Checklist',
      learn: 'At competition, you don\'t have time for leisurely investigation. Use this tiered checklist:<br><br><strong>Tier 1 (30 seconds):</strong> Is robot connected? Correct OpMode selected? Init AND Start pressed? Cables seated?<br><strong>Tier 2 (2 minutes):</strong> Read the error message. Hardware Map error? NullPointerException? Check telemetry — what state is it stuck in?<br><strong>Tier 3 (5 minutes):</strong> Add telemetry to the broken method. Check motor directions. Check sensor values. Verify update() calls.<br><strong>Tier 4 (last resort):</strong> Revert to last working code. Disable broken subsystem. Use backup autonomous.',
      check: {
        question: 'The robot crashes on Init with "device not found: left_Drive". Where do you look?',
        type: 'multiple_choice',
        options: [
          { text: 'Check if the motor is physically plugged in and the Hardware Map name matches exactly (including capitalization)', correct: true, explanation: 'Correct! "left_Drive" with a capital D won\'t match "left_drive" in the config. This is a Tier 1/2 check — takes 30 seconds to verify. Copy-paste names from the configuration, never type from memory.' },
          { text: 'Reinstall the FTC SDK', correct: false, explanation: 'The SDK is fine. "Device not found" always means a name mismatch or unplugged hardware. Check the simple things first.' },
          { text: 'Rewrite the Hardware Map initialization code', correct: false, explanation: 'The code structure is probably fine — just the string name is wrong. A one-character fix, not a rewrite.' },
          { text: 'Replace the motor', correct: false, explanation: 'Hardware replacement is a last resort. A "device not found" error is always a configuration/naming issue, not a hardware failure.' }
        ]
      }
    },
    {
      id: 'failsafes',
      title: 'Fail-Safes and Graceful Degradation',
      learn: 'Good competition code handles failure <strong>gracefully</strong>. If the color sensor dies, your autonomous should still park. If path following loses odometry, switch to timed driving. Something is always better than nothing — and nothing is what you get when the robot crashes.<br><br>Build checks for sensor garbage (NaN, impossibly large values) and fall back to simpler strategies instead of crashing. The goal isn\'t perfection — it\'s <strong>graceful degradation</strong>.',
      code: {
        language: 'java',
        snippet: `// Instead of crashing on bad sensor data:
double distance = distanceSensor.getDistance(DistanceUnit.CM);

if (Double.isNaN(distance) || distance > 300) {
    // Sensor disconnected or reading garbage
    telemetry.addData("WARNING", "Distance sensor unreliable!");
    useTimerFallback = true;
}

// Fallback: if sensor dies, use timer-based driving
if (useTimerFallback) {
    if (timer.seconds() < 2.0) {
        drivetrain.drive(0.3, 0);
    } else {
        drivetrain.stop();
    }
}`
      },
      check: {
        question: 'Your color sensor returns NaN during autonomous. What should your code do?',
        type: 'multiple_choice',
        options: [
          { text: 'Crash with an error so the driver knows something is wrong', correct: false, explanation: 'Crashing means the robot does NOTHING for the rest of autonomous. Zero points. A fallback strategy gets you some points.' },
          { text: 'Keep trying to read the sensor until it works', correct: false, explanation: 'If the sensor is disconnected, it will never work. You\'d be stuck in an infinite loop while the match timer ticks away.' },
          { text: 'Fall back to a simpler strategy — skip the color-dependent action and park for guaranteed points', correct: true, explanation: 'Correct! Graceful degradation means doing the best you can with what\'s working. Parking is worth points. Color-based scoring is worth more points, but zero points from a crash is the worst outcome.' },
          { text: 'Ignore the NaN and use the value anyway', correct: false, explanation: 'NaN propagates through math — any calculation with NaN produces NaN. Your motor powers would become NaN, which the SDK treats as 0. The robot freezes.' }
        ]
      },
      mentorTip: 'At competition, your backup autonomous should be dead simple: drive forward, park. No sensors, no path following, just motor power and a timer. If everything else fails, this gets you parking points. Always have it ready.'
    },
    {
      id: 'debug-under-pressure',
      title: 'Debug Under Pressure: the program',
      learn: 'Every lesson in this phase showed one bug on its own. The program below is a whole Phase 4-style autonomous \u2014 <strong>BuzzAuto</strong>: a Robot class with an intake, a lift held by a P controller, and a Pedro follower driven by a state machine \u2014 and <strong>five bugs are hidden in it</strong>. Each one matches a lesson in this phase: a double <code>update()</code>, an inverted <code>isBusy()</code> check, a kP catastrophe, a silent <code>return</code>, and a missing <code>telemetry.update()</code>.<br><br><strong>Read the whole program before you change a line.</strong> Write down every place you suspect and the lesson it matches. Some code that looks odd is correct \u2014 \u201cfixing\u201d working code is how new bugs are born.<br><br>Load the program into the deliverable editor, fix it in place, and mark every fix with a comment that starts <code>// BUG:</code> and says what was wrong <em>because</em> of what \u2014 for example <code>// BUG: &lt;what went wrong&gt; because &lt;why it happened&gt;</code>. The checker verifies each fix and that the program is still this program, so a rewrite from scratch does not count.',
      code: { language: 'java', kit: 'phase5' },
      check: {
        question: 'Before changing any line, what do you do first?',
        type: 'multiple_choice',
        options: [
          { text: 'Fix the first line that looks wrong, then run the checker to see what changed', correct: false, explanation: 'Fixing while you read means changing code before you understand it \u2014 and the first line that looks wrong may be correct. Read everything first.' },
          { text: 'Rewrite the program from scratch so it is clean', correct: false, explanation: 'A rewrite throws away the working parts and hides what the bugs were. The checker also expects this program, fixed in place.' },
          { text: 'Read the whole program once and list the places you suspect, with the lesson each matches', correct: true, explanation: 'Correct! A list of suspects, each tied to a known bug pattern, turns five mysteries into five hypotheses you can check one at a time \u2014 the scientific method from the start of this phase.' },
          { text: 'Add sleep() calls between the steps until the robot behaves', correct: false, explanation: 'Sleeps change the timing and mask symptoms. The root-cause lesson showed why that is a symptom fix, not a bug fix.' }
        ]
      },
      mentorTip: 'Time it: 20 minutes is a realistic pit-stop budget. Ask the student to read their suspect list out loud before they edit \u2014 if they cannot say which lesson a suspect matches, they are guessing. You can still hand out your own broken program instead and approve it through mentor review.'
    },
    {
      id: 'pre-match',
      title: 'Pre-Match Checklist',
      learn: 'Before every match, run through this:<br><br>\u2022 Battery above 13.0V (check with Driver Station)<br>\u2022 Correct autonomous selected<br>\u2022 All motors spin freely (no physical obstructions)<br>\u2022 All sensors returning sane values (check telemetry during Init)<br>\u2022 Robot placed in exact starting position (use alignment marks)<br>\u2022 Gamepads connected and mapped correctly<br><br>This takes 60 seconds and prevents the most common competition failures. Teams that skip this step lose matches to preventable problems.',
      check: {
        question: 'Your battery reads 11.8V before a match. What should you do?',
        type: 'multiple_choice',
        options: [
          { text: 'It\'s fine — the robot will work at slightly lower speed', correct: false, explanation: '11.8V is dangerously low. Your autonomous will undershoot every target, and the robot may brown out (lose power) mid-match.' },
          { text: 'Swap to a fully charged battery immediately', correct: true, explanation: 'Correct! 13.0V is the minimum for reliable operation. Below that, motor performance degrades unpredictably and the robot risks browning out during high-current actions like driving and shooting simultaneously.' },
          { text: 'Lower all motor powers in code to compensate', correct: false, explanation: 'You don\'t have time to retune all your constants before a match. And lower powers mean slower, less competitive performance. Just swap the battery.' },
          { text: 'Tell the drivers to go easy on the controls', correct: false, explanation: 'Drivers shouldn\'t have to compensate for hardware problems. A fresh battery costs 30 seconds to swap and solves the problem completely.' }
        ]
      },
      mentorTip: 'The best teams at competition have a laminated checklist taped to their pit table. They run through it before EVERY match, even when they\'re rushed. The 60 seconds it takes has saved more matches than any amount of code optimization.'
    }
  ];

  /* ══════════════════════════════════════════════════════════════════════════
     ADVANCED MODULE 1 — Command-Based Programming
     ══════════════════════════════════════════════════════════════════════ */
  var ADVANCED_1_CONTENT = {
    type: 'advanced',
    title: 'Command-Based Programming with Ivy',
    estimatedTime: '30 minutes',
    sections: [
      {
        title: 'Why Command-Based?',
        content: 'In Phases 2-5, you built subsystems with state machines and called <code>update()</code> every loop. This works well for simple robots. But as your robot gets more complex — 6+ subsystems, multi-step autonomous sequences, mechanisms that need to coordinate timing — manually managing all those state transitions becomes fragile.<br><br>Command-Based architecture solves this with a <strong>scheduler</strong> that handles orchestration. Instead of writing state machines yourself, you define small, reusable <strong>commands</strong> and let the scheduler run them.<br><br><strong>The key mental shift:</strong> In your current architecture, the OpMode decides what happens and when. In command-based, you declare <em>what should happen</em> and the scheduler figures out the <em>when</em>.<br><br>Pedro Pathing ships its own command library, <strong>Ivy</strong>, and its docs recommend a command framework over a hand-written state machine. You already used three lines of it in Phase 4 to follow a path; this module is the rest.'
      },
      {
        title: 'Commands: The Building Blocks',
        content: 'A command is a small, self-contained action with four lifecycle methods: <code>start()</code> runs once when the command is scheduled, <code>execute()</code> runs every loop, <code>done()</code> returns true when the command is finished, and <code>end(endCondition)</code> cleans up — whether the command finished, was interrupted or was suspended.<br><br>Most commands need no class at all. Build them with <code>Command.build()</code> and lambdas; every setter is optional. To reuse a command with different parameters, wrap the builder in a static method — each call returns a fresh, stateless command. Only a command that must keep its own internal state needs the class form (<code>implements Command</code>, with <code>start</code>/<code>execute</code>/<code>done</code>/<code>end</code> plus <code>requirements()</code> and the priority methods).',
        code: `// Builder form: the normal way to write a command
Command raiseArm = Command.build()
    .setStart(() -> pidController.setTarget(RAISED_ARM_POSITION))
    .setExecute(() -> {
        armMotor.setPower(pidController.calculate(armMotor.getCurrentPosition()));
    })
    .setDone(() -> Math.abs(pidController.getTarget() - armMotor.getCurrentPosition()) < 10)
    .setEnd(endCondition -> armMotor.setPower(0))
    .requiring(armMotor);

// Reusable form: a static method that returns a fresh command each call
public static Command raiseArm(double target) {
    return Command.build()
        .setStart(() -> pid.setTarget(target))
        .setExecute(() -> armMotor.setPower(pid.calculate(armMotor.getCurrentPosition())))
        .setDone(() -> Math.abs(target - armMotor.getCurrentPosition()) < 10)
        .setEnd(endCondition -> armMotor.setPower(0))
        .requiring(armMotor);
}`
      },
      {
        title: 'Running Commands: The Scheduler',
        content: 'The <strong>Scheduler</strong> is a static class — there is no instance to create. <code>schedule(cmd)</code> (or <code>cmd.schedule()</code>) hands it a command. <code>Scheduler.execute()</code>, called once per loop, runs one cycle of every active command: <code>execute()</code> on each, checks which are done, starts queued commands whose requirements freed up. Commands scheduled together run <strong>in parallel</strong> by default. <code>cmd.cancel()</code> stops one early. <code>Scheduler.reset()</code> clears everything — call it at the top of every OpMode, because the scheduler is static and commands would otherwise carry over from the previous OpMode.',
        code: `import com.qualcomm.robotcore.eventloop.opmode.LinearOpMode;
import com.qualcomm.robotcore.eventloop.opmode.TeleOp;
import com.pedropathing.ivy.Scheduler;

import static com.pedropathing.ivy.commands.Commands.*;
import static com.pedropathing.ivy.groups.Groups.*;

@TeleOp
public class MyOpMode extends LinearOpMode {
    @Override
    public void runOpMode() {
        //Since the scheduler is static, we need to reset it before each OpMode
        //so commands don't carry over from one OpMode to the next
        Scheduler.reset();

        // Initialize hardware
        DcMotor armMotor = hardwareMap.get(DcMotor.class, "arm");
        Servo claw = hardwareMap.get(Servo.class, "claw");

        // Define commands
        Command raiseArm = Command.build()
            .setExecute(() -> armMotor.setPower(0.5))
            .setDone(() -> armMotor.getCurrentPosition() > 1000)
            .setEnd(endCondition -> armMotor.setPower(0))
            .requiring(armMotor);

        Command openClaw = instant(() -> claw.setPosition(1.0));

        // Compose: raise the arm, wait 200ms, then open the claw
        Command sequence = sequential(
                raiseArm,
                waitMs(200),
                openClaw
        );

        waitForStart();

        // Schedule the sequence when the OpMode starts
        schedule(sequence);

        while (opModeIsActive()) {
            // Run the scheduler each loop
            Scheduler.execute();
        }
    }
}`
      },
      {
        title: 'Composition: The Real Power',
        content: 'A composition is a command made of commands, so they nest freely. <code>sequential(a, b, c)</code> runs them one after another (or <code>a.then(b)</code>); <code>parallel(a, b)</code> runs them together and finishes when all are done (<code>a.with(b)</code>); <code>race(a, b)</code> finishes when the <em>first</em> one does and cancels the rest; <code>deadline(d, a, b)</code> finishes when <code>d</code> does. Utilities from <code>Commands</code>: <code>instant(() -> …)</code> runs once, <code>waitMs(n)</code> pauses, <code>waitUntil(cond)</code> waits for a condition, <code>infinite(() -> …)</code> runs until cancelled. Decorators return a new command: <code>.until(cond)</code> (a race against <code>waitUntil</code>), <code>.unless(cond)</code> skips it. There is no timeout decorator — race against <code>waitMs()</code> instead.',
        code: `import static com.pedropathing.ivy.commands.Commands.*;
import static com.pedropathing.ivy.groups.Groups.*;

// A timed intake: setEnd() stops the motor however the command ends
public static Command runIntake(Intake intake, double seconds) {
    ElapsedTime timer = new ElapsedTime();
    return Command.build()
        .setStart(() -> timer.reset())
        .setExecute(() -> intake.run(1.0))
        .setDone(() -> timer.seconds() >= seconds)
        .setEnd(endCondition -> intake.run(0))
        .requiring(intake);
}

// Sequential: drive, intake for 2 s, drive back
Command autoSequence = sequential(
    follow(follower, toPickup()),
    runIntake(intake, 2.0),
    follow(follower, toScore())
);

// Parallel: spin up the shooter WHILE driving
Command scorePrep = parallel(follow(follower, toShoot()), shooter.spinUp(290));

// Give up on a path after 5 s
Command scoreOrSkip = race(follow(follower, toScore()), waitMs(5000));`
      },
      {
        title: 'Pedro Commands',
        content: 'Ivy ships two commands for the follower (<code>import static com.pedropathing.ivy.pedro.PedroCommands.*;</code>). <code>follow(follower, path)</code> drives the path and finishes as soon as the follower stops actively tracking it; the heading comes from the interpolation you chained onto the path. <code>hold(follower, p.of(120, 80, 0))</code> makes the robot go to that pose and hold it there; <code>hold(follower)</code> holds the pose the robot is at when the command is created, so in a routine you build ahead of time, pass the pose. Unlike <code>follow()</code>, <code>hold()</code> finishes straight away: it hands the follower its target and the next command starts at once, while the follower keeps holding until it is given something else to do (the next <code>follow()</code>). Both are ordinary commands, so they compose with everything else. Remember: the follower still needs <code>follower.update()</code> every loop next to <code>Scheduler.execute()</code>.',
        code: `Command auto = sequential(
    follow(follower, shootPreloads),
    Shooter.shoot(), // Call the shoot Command.
    instant(() -> claw.open()),
    parallel( // Follow the path while running the intake.
        follow(follower, pickupCloseSpikemark),
        instant(() -> intake.activate())
    )
);

// Shoot from the start without getting pushed off it
Command shootFirst = sequential(
    hold(follower, startPose),     // done at once; the follower keeps holding startPose
    Shooter.shoot(),               // runs while the robot holds its spot
    follow(follower, toPickup())   // a new path replaces the hold
);`
      },
      {
        title: 'Requirements and Priorities',
        content: '<code>.requiring(x)</code> declares that a command uses <code>x</code> — any object: a motor, a servo, or your own subsystem class. Ivy has no subsystem base class; a requirement is whatever you pass in. When a new command needs something a running command already holds, priorities decide (default 0). A higher priority wins and the running command\'s <strong>InterruptedBehavior</strong> applies: <code>END</code> (default) stops it for good, <code>SUSPEND</code> pauses it and resumes it later. A lower priority triggers the newcomer\'s <strong>BlockedBehavior</strong>: <code>CANCEL</code> (default) or <code>QUEUE</code>. Equal priority uses <strong>ConflictBehavior</strong>: <code>OVERRIDE</code> (default — the newest command takes over), <code>QUEUE</code> or <code>CANCEL</code>. In every case <code>end()</code> runs on the command that lost, which is why cleanup belongs in <code>setEnd()</code>. Requirements are optional — plenty of teams ship without them — but they turn "the intake can only do one thing at a time" into a rule the scheduler enforces.'
      },
      {
        title: 'When to Use Command-Based vs Phase 2 Architecture',
        content: '<strong>Stick with Phase 2 architecture when:</strong> 3 or fewer subsystems, fewer than 10 auto steps, team is still learning, you want explicit control over timing.<br><br><strong>Consider command-based when:</strong> 5+ subsystems needing coordination, complex parallel autonomous actions, multiple programmers working on different sequences, frequent state transition bugs.<br><br>Command-based isn\'t "better" — it\'s more abstract. That abstraction helps at scale but adds complexity for simple robots. For path following the choice is made for you: Pedro\'s own docs recommend Ivy\'s <code>follow()</code> over a hand-written state machine. For the rest of the robot it is your team\'s call.'
      },
      {
        title: 'Installing Ivy',
        content: 'Ivy is one Gradle line in <code>build.dependencies.gradle</code>, next to the Pedro Pathing dependencies (both are published on Maven Central, and <code>mavenCentral()</code> is already in the Quickstart\'s repositories):<br><br><code>implementation \'com.pedropathing.ivy:pedro:1.1.1\'</code><br><br><strong>FTCLib</strong> and <strong>SolversLib</strong> are the older command libraries, modelled on WPILib (FRC\'s framework): the same ideas under different names, and no built-in follow command. If you adopt command-based, start by refactoring one subsystem at a time. Don\'t rewrite everything at once.'
      }
    ],
    deliverable: {
      title: 'Command-Based Refactor',
      description: 'Take your Phase 4 autonomous and rebuild it as Ivy commands.',
      requirements: [
        'Scheduler.reset() in init and Scheduler.execute() once per loop, next to follower.update()',
        'Every path followed with follow(follower, path) from PedroCommands',
        'A runIntake(seconds) command built with Command.build() that stops the motor in setEnd()',
        'Every command declares what it uses with .requiring(...)',
        'The routine is one sequential(...) composition — no state enum',
        'Compare both versions: which is easier to read and modify?'
      ]
    }
  };

  /* ══════════════════════════════════════════════════════════════════════════
     ADVANCED MODULE 2 — Competition Strategy Engineering
     ══════════════════════════════════════════════════════════════════════ */
  var ADVANCED_2_CONTENT = {
    type: 'advanced',
    title: 'Competition Strategy Engineering',
    estimatedTime: '15 minutes',
    sections: [
      {
        title: 'Strategy-Driven Auto Design',
        content: '<strong>The wrong way:</strong> What\'s the maximum score? Build that. It works 60% of the time. It fails at competition.<br><br><strong>The right way:</strong> Work backwards from match strategy. What does our alliance need? What\'s the minimum reliable contribution? How do we maximize reliability? Only then: can we add more scoring?<br><br>A 5-point auto that works 100% of the time is worth more than a 15-point auto that works 40% of the time. Reliability compounds over a tournament.'
      },
      {
        title: 'Expected Value Calculation',
        content: 'Before committing to an autonomous strategy, calculate expected value:',
        code: `// Expected Points = (Success Rate) × (Points if Success) + (Failure Rate) × (Points if Failure)

// Simple Auto: 95% × 5 + 5% × 0 = 4.75 expected points
// Complex Auto: 60% × 15 + 40% × 2 = 9.8 expected points
// Risky Auto:  30% × 25 + 70% × (-5) = 4.0 expected points

// The Risky Auto has the HIGHEST max score
// but the LOWEST expected value!`
      },
      {
        title: 'Building a Tiered Auto System',
        content: 'Competition-ready teams have a <strong>tiered system</strong>, not one autonomous:<br><br><strong>Tier 1 — "Always Works"</strong> (elimination rounds): Simplest path, minimum viable points, no sensor dependencies. This is your safety net.<br><br><strong>Tier 2 — "Usually Works"</strong> (most qualification matches): Moderate complexity, competitive scoring, has fallback behavior.<br><br><strong>Tier 3 — "High Ceiling"</strong> (when you need a big score): Maximum scoring potential, complex paths. Used strategically.<br><br>Drivers select the tier on the Driver Station during init — it\'s a strategic decision, not a coding one.'
      },
      {
        title: 'Fail-Safe Design Patterns',
        content: 'Three essential patterns:',
        code: `// Pattern 1: Timer-Based Fallback
// If a path takes too long, give up on it and move on to parking
Command scoreOrSkip = race(follow(follower, toScore()), waitMs(5000));
Command routine = sequential(scoreOrSkip, follow(follower, park()));

// Pattern 2: Sensor Validation
double distance = distanceSensor.getDistance(DistanceUnit.CM);
if (Double.isNaN(distance) || distance > 300) {
    useTimerFallback = true;
}

// Pattern 3: Autonomous End Protection (in loop())
if (autoTimer.seconds() > 27.0 && !parking) {
    // <3 seconds left — cancel the routine and park!
    routine.cancel();
    schedule(follow(follower, park()));
    parking = true;
}`
      },
      {
        title: 'Post-Match Review',
        content: 'After every match, answer five questions: Did the auto complete fully? Was the failure code, mechanical, or strategic? What was actual vs expected point contribution? Did anything unexpected happen? What one fix has the highest impact?<br><br>Keep a match log tracking auto tier used, expected points, actual points, failure mode, and fix applied. After 5+ matches, patterns emerge — use data, not feelings, to make strategic decisions.'
      },
      {
        title: 'The Engineering Mindset',
        content: 'Competition programming is not about writing impressive code. It\'s about <strong>delivering reliable performance under pressure</strong>. The best teams ship early and iterate, test under match conditions, make data-driven decisions, prioritize ruthlessly, and stay calm in the pit. This isn\'t coding skill — it\'s engineering discipline.'
      }
    ],
    deliverable: {
      title: 'Strategy Analysis',
      description: 'Analyze your team\'s current autonomous strategy using the frameworks from this module.',
      requirements: [
        'Calculate expected value for your current autonomous (success rate \u00d7 points)',
        'Design a 3-tier autonomous system with clear tier selection criteria',
        'Add timer-based fallbacks and end-of-auto protection to your existing code',
        'Create a match log template your team can use at competition',
        'Write a 1-page strategy document for your next competition'
      ]
    }
  };

  /* ══════════════════════════════════════════════════════════════════════════
     CAPSTONE PROJECT — Full Competition Autonomous
     ══════════════════════════════════════════════════════════════════════ */
  var CAPSTONE_CONTENT = {
    type: 'capstone',
    title: 'Full Competition Autonomous',
    estimatedTime: '8-14 sessions',
    intro: 'This is the culmination of everything you\'ve learned. Build a complete, competition-grade autonomous routine from scratch — one that could run in an actual FTC match. There are no step-by-step instructions. You will make architecture decisions, debug problems, tune constants, and make strategic trade-offs.',
    scenario: 'You are given access to a robot with: mecanum drivetrain (4 DC motors), dead wheel odometry, one intake mechanism, one scoring mechanism, one color sensor, and one distance sensor. Build an autonomous that scores as many points as possible in 30 seconds.',
    requirements: [
      { category: 'Architecture (Phase 2)', items: [
        'All hardware wrapped in proper subsystem classes with private fields and public methods',
        'A Robot class that initializes all subsystems',
        'Enum-based state machines in every subsystem that needs them',
        'Zero direct hardware calls in the OpMode'
      ]},
      { category: 'Sensors (Phase 3)', items: [
        'At least one sensor-driven decision (color sorting, distance stopping, etc.)',
        'Sensor filtering — no single-reading decisions',
        'Fallback behavior if sensor returns garbage data'
      ]},
      { category: 'Path Following (Phase 4)', items: [
        'Pedro Pathing 3 for all driving with at least 4 distinct poses from a PoseFactory',
        'A heading interpolation (.linear / .constant / .tangent) chained on every path',
        'follower.update() and Scheduler.execute() each called exactly once per loop',
        'Poses as class fields, each path returned by its own method, the routine composed with sequential()'
      ]},
      { category: 'Robustness (Phase 5)', items: [
        'Telemetry displaying: current state, sensor values, motor powers, loop time',
        'Timer-based fallback if any path takes too long',
        'Emergency park if less than 3 seconds remain',
        'Survives 5 consecutive runs without crashing'
      ]},
      { category: 'Strategy (Advanced)', items: [
        'Alliance mirroring — one codebase for both sides (a mirrored PoseFactory; use Pedro 3.0.1 or newer, 3.0.0 mirrored headings incorrectly)',
        'Alliance selection via gamepad during init_loop()',
        'Documented expected value calculation'
      ]}
    ],
    deliverables: [
      'The complete code — all subsystem files, Robot class, and autonomous OpMode',
      'Strategy document (1 page) — scoring strategy, expected value, fallback plan, risks',
      'Tuning log — AutoTune results, Constants.java values, accuracy observations, bugs fixed',
      'Live demo — 5 consecutive runs, at least 4 scoring within 80% of predicted value',
      'Code review defense — explain any part of your code when asked'
    ],
    rubric: [
      { category: 'Architecture', weight: 25, description: 'Clean subsystem boundaries, proper encapsulation, Robot class pattern' },
      { category: 'Path Following & Precision', weight: 25, description: 'Smooth paths, consistent execution, correct API usage' },
      { category: 'Robustness', weight: 20, description: 'Sensor filtering, fallbacks, telemetry, no crashes' },
      { category: 'Strategy & Decisions', weight: 15, description: 'Sensor decisions work, mirroring works, clear reasoning' },
      { category: 'Code Quality & Understanding', weight: 15, description: 'Readable, well-commented, student can explain everything' }
    ]
  };

  /* ══════════════════════════════════════════════════════════════════════════
     PHASE LESSONS REGISTRY
     ══════════════════════════════════════════════════════════════════════ */
  window.PHASE_LESSONS = {
    phase1: PHASE_1_LESSONS,
    phase2: PHASE_2_LESSONS,
    phase3: PHASE_3_THEORY.concat(PHASE_3_LESSONS),
    phase4: PHASE_4_THEORY.concat(PHASE_4_LESSONS),
    phase5: PHASE_5_THEORY.concat(PHASE_5_LESSONS)
  };

  window.ADVANCED_CONTENT = {
    advanced_command: ADVANCED_1_CONTENT,
    advanced_strategy: ADVANCED_2_CONTENT,
    capstone: CAPSTONE_CONTENT
  };

  // Phase order, names and unlock chain (mirrors PHASES in pages/curriculum.html; used by the report).
  window.PHASE_META = [
    { id: 'phase0', num: 0, name: 'Java Readiness', unlockReq: null },
    { id: 'phase1', num: 1, name: 'Make It Move', unlockReq: 'phase0' },
    { id: 'phase2', num: 2, name: 'Make It Structured', unlockReq: 'phase1' },
    { id: 'phase3', num: 3, name: 'Make It Smart', unlockReq: 'phase2' },
    { id: 'phase4', num: 4, name: 'Make It Precise', unlockReq: 'phase3' },
    { id: 'phase5', num: 5, name: 'Make It Robust', unlockReq: 'phase4' },
    { id: 'advanced_command', num: 'A1', name: 'Command-Based Programming', unlockReq: 'phase5' },
    { id: 'advanced_strategy', num: 'A2', name: 'Competition Strategy', unlockReq: 'phase5' },
    { id: 'capstone', num: 'C', name: 'Full Competition Autonomous', unlockReq: 'phase5' }
  ];

  // Bayesian Knowledge Tracing parameters (js/bkt.js). Tunable here without code changes.
  //   prior = P(known before any evidence), learn = P(transition to known per attempt),
  //   guess = P(correct | not known), slip = P(incorrect | known)
  window.BKT_PARAMS = {
    version: 'bkt-1',
    defaults: { prior: 0.30, learn: 0.20, guess: 0.25, slip: 0.10 },
    phases: {
      phase0: { guess: 0.25 },                    // 4-option multiple choice
      phase3: { prior: 0.25, guess: 0.15 },       // theory answers: harder to guess
      phase4: { prior: 0.25, guess: 0.15 },
      phase5: { prior: 0.25, guess: 0.15 }
    }
  };

  /* ══════════════════════════════════════════════════════════════════════════
     SYNTAX HIGHLIGHTER — inline styles, no CSS classes
     ══════════════════════════════════════════════════════════════════════ */
  function highlightJava(code) {
    // 1. HTML-escape raw code so < > & are safe
    var escaped = code
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');

    // 2. Single-pass: extract comments, strings, and annotations into placeholders
    var tokens = [];
    var tokenized = escaped.replace(/(\/\/[^\n]*)|("(?:[^"\\]|\\.)*")|(@\w+)/g, function(match) {
      var idx = tokens.length;
      tokens.push(match);
      return '\x00TOK' + idx + '\x00';
    });

    // 4. Keywords
    var keywords = ['public', 'private', 'protected', 'class', 'void', 'int', 'double', 'boolean', 'float', 'String', 'if', 'else', 'while', 'for', 'return', 'new', 'import', 'extends', 'implements', 'static', 'final', 'this', 'true', 'false', 'null', 'enum', 'switch', 'case', 'break', 'try', 'catch', 'throws', 'throw', 'override', 'Override'];
    keywords.forEach(function(kw) {
      var regex = new RegExp('\\b(' + kw + ')\\b', 'g');
      tokenized = tokenized.replace(regex, '<span class="syn-kw">$1</span>');
    });

    // 5. FTC-specific types
    var types = ['DcMotor', 'Servo', 'HardwareMap', 'LinearOpMode', 'OpMode', 'Gamepad', 'Telemetry', 'ElapsedTime', 'Range', 'Pose', 'PoseFactory', 'Path', 'Paths', 'Follower', 'Constants', 'Command', 'Scheduler', 'PedroCommands', 'EndCondition', 'ColorSensor', 'ColorRangeSensor', 'DistanceSensor', 'TouchSensor', 'TeleOp', 'Autonomous', 'DistanceUnit', 'Direction', 'Math'];
    types.forEach(function(t) {
      var regex = new RegExp('\\b(' + t + ')\\b', 'g');
      tokenized = tokenized.replace(regex, '<span class="syn-type">$1</span>');
    });

    // 6. Numbers
    tokenized = tokenized.replace(/\b(\d+\.?\d*)\b/g, '<span class="syn-num">$1</span>');

    // 7. Restore tokens with their colours (.syn-* classes in css/curriculum.css)
    var html = tokenized.replace(/\x00TOK(\d+)\x00/g, function(m, idx) {
      var tok = tokens[parseInt(idx)];
      if (tok.charAt(0) === '/') {
        // Comment
        return '<span class="syn-cm">' + tok + '</span>';
      } else if (tok.charAt(0) === '@') {
        // Annotation
        return '<span class="syn-ann">' + tok + '</span>';
      } else {
        // String
        return '<span class="syn-str">' + tok + '</span>';
      }
    });

    return html;
  }

  /* ══════════════════════════════════════════════════════════════════════════
     LESSON RENDERER
     ══════════════════════════════════════════════════════════════════════ */

  // State: tracks which sections are completed and current progress
  var lessonState = {
    phaseId: null,
    completed: [],    // array of completed section IDs
    answeredChecks: {} // sectionId -> true (correctly answered)
  };

  function esc(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  // Words as the student sees them counted (whitespace-separated).
  function wordCount(s) {
    return String(s || '').trim().split(/\s+/).filter(Boolean).length;
  }
  function minWordsOf(check) {
    return (check && check.minWords) || 30;
  }
  function findLessonSection(phaseId, secId) {
    var sections = window.PHASE_LESSONS && window.PHASE_LESSONS[phaseId];
    if (!sections) return null;
    for (var i = 0; i < sections.length; i++) if (sections[i].id === secId) return sections[i];
    return null;
  }

  /* ── Code snippets: a section's code is inline (snippet) or the Phase 5 kit program ── */
  var KIT_PLACEHOLDER = '// The Debug Under Pressure program is not loaded.';
  function kitSource() {
    var kit = window.RT_PHASE5_KIT;
    return kit && typeof kit.source === 'string' ? kit.source : null;
  }
  function codeSnippet(code) {
    if (!code) return '';
    if (code.kit) return kitSource() || KIT_PLACEHOLDER;
    return code.snippet || '';
  }

  /* ── Multiple choice: seeded option order + re-read lock ─────────────────
     Option order is a Fisher–Yates shuffle driven by mulberry32(fnv1a(phaseId|secId|attempt)),
     so it is stable across reloads (attempt = stored mc attempts for the section) and changes
     after every wrong answer. Consecutive attempts never produce the same order. */
  function fnv1a(str) {
    var h = 0x811c9dc5;
    str = String(str);
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h >>> 0;
  }
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function _shuffledOrder(phaseId, secId, n, attempt) {
    var rnd = mulberry32(fnv1a(phaseId + '|' + secId + '|' + attempt));
    var p = [];
    for (var i = 0; i < n; i++) p.push(i);
    for (var k = n - 1; k > 0; k--) {
      var j = Math.floor(rnd() * (k + 1));
      var t = p[k]; p[k] = p[j]; p[j] = t;
    }
    return p;
  }
  function mcOrder(phaseId, secId, n, attempt) {
    n = Math.max(0, n | 0);
    attempt = Math.max(0, Math.floor(Number(attempt) || 0));
    var prev = _shuffledOrder(phaseId, secId, n, 0);
    for (var a = 1; a <= attempt; a++) {
      var cur = _shuffledOrder(phaseId, secId, n, a);
      if (n > 1 && cur.join(',') === prev.join(',')) cur = cur.slice(1).concat(cur[0]);
      prev = cur;
    }
    return prev;
  }
  function lockMs() {
    var v = window.RT_MC_LOCK_MS;
    return typeof v === 'number' && v >= 0 ? v : 20000;
  }
  function theoryCooldownMs() {
    var v = window.RT_THEORY_COOLDOWN_MS;
    return typeof v === 'number' && v >= 0 ? v : 10000;
  }
  function storedMcAttempts(phaseId, secId) {
    try {
      var list = window.RTStore.get().curriculum.attempts || [];
      var n = 0;
      for (var i = 0; i < list.length; i++) {
        var a = list[i];
        if (a && a.kind === 'mc' && a.phaseId === phaseId && a.sectionId === secId) n++;
      }
      return n;
    } catch (e) { return 0; }
  }
  function mcOptionsHtml(phaseId, sec, attempt) {
    var opts = sec.check.options || [];
    var order = mcOrder(phaseId, sec.id, opts.length, attempt);
    var html = '';
    for (var pos = 0; pos < order.length; pos++) {
      var o = order[pos];
      html += '<div class="les-opt" id="les-opt-' + sec.id + '-' + o + '" data-opt="' + o + '" data-pos="' + pos + '" onclick="window._answerCheck(\'' + sec.id + '\',' + o + ')">';
      html += '<div class="les-opt-letter">' + String.fromCharCode(65 + pos) + '</div>';
      html += '<div class="les-opt-text">' + esc(opts[o].text) + '</div>';
      html += '</div>';
    }
    return html;
  }
  function lockNoteHtml(secId, msLeft) {
    return '<div class="les-lock-note" id="les-locknote-' + secId + '">Re-read the section \u2014 try again in <span id="les-lock-' + secId + '">' + Math.max(0, Math.ceil(msLeft / 1000)) + '</span> s</div>';
  }

  window.RTLessons = { mcOrder: mcOrder };
  Object.defineProperty(window.RTLessons, 'LOCK_MS', { get: lockMs, enumerable: true });

  /**
   * Render the full interactive lesson for a phase.
   * @param {string} phaseId - e.g. 'phase1'
   * @param {Array} sections - array of section objects
   * @param {string} containerId - DOM id to render into
   * @param {Array} completedSections - previously completed section IDs from local progress
   */
  window.renderLessons = function (phaseId, sections, containerId, completedSections) {
    lessonState.phaseId = phaseId;
    lessonState.completed = completedSections ? completedSections.slice() : [];
    lessonState.answeredChecks = {};

    // Mark previously completed checks as answered
    lessonState.completed.forEach(function (id) { lessonState.answeredChecks[id] = true; });

    var el = document.getElementById(containerId);
    if (!el) return;

    var totalSections = sections.length;
    var doneCount = lessonState.completed.length;

    // Find first incomplete section
    var firstIncomplete = -1;
    for (var f = 0; f < sections.length; f++) {
      if (lessonState.completed.indexOf(sections[f].id) === -1) {
        firstIncomplete = f;
        break;
      }
    }
    if (firstIncomplete === -1) firstIncomplete = sections.length; // all done

    // Estimated time
    var estMinutes = Math.max(5, sections.length * 2);

    var html = '';

    // Progress bar
    html += '<div class="les-progress-wrap">';
    html += '<div class="les-progress-bar"><div class="les-progress-fill" id="les-progress-fill" style="width:' + Math.round((doneCount / totalSections) * 100) + '%"></div></div>';
    html += '<div class="les-progress-text"><span id="les-progress-label">Section ' + (Math.min(firstIncomplete + 1, totalSections)) + ' of ' + totalSections + '</span><span>About ' + estMinutes + ' min</span></div>';
    html += '</div>';

    // Sections
    for (var i = 0; i < sections.length; i++) {
      var sec = sections[i];
      var isDone = lessonState.completed.indexOf(sec.id) !== -1;
      var isActive = (i === firstIncomplete);
      var isLocked = (i > firstIncomplete && !isDone);

      html += '<div class="les-section' + (isDone ? ' done' : '') + (isActive ? ' active' : '') + (isLocked ? ' locked' : '') + (sec.isTheory ? ' les-theory' : '') + '" id="les-sec-' + sec.id + '" data-idx="' + i + '">';

      // Section header
      html += '<div class="les-sec-header" onclick="window._toggleSection(\'' + sec.id + '\')">';
      if (isDone) {
        html += '<div class="les-sec-check">&#10003;</div>';
      } else if (isLocked) {
        html += '<div class="les-sec-lock">' + (window.RT_ICONS ? window.RT_ICONS.lock : '') + '</div>';
      } else {
        html += '<div class="les-sec-num' + (sec.isTheory ? ' les-sec-num-theory' : '') + '">' + (i + 1) + '</div>';
      }
      html += '<div class="les-sec-title">' + esc(sec.title) + '</div>';
      if (sec.isTheory && !isDone) html += '<span class="les-theory-badge">\ud83d\udcd0 THEORY</span>';
      if (isDone) html += '<div class="les-sec-expand">&#9660;</div>';
      html += '</div>';

      // Section body (hidden if locked or collapsed-done)
      html += '<div class="les-sec-body" id="les-body-' + sec.id + '" style="' + (isActive ? '' : 'display:none') + '">';

      // Learn block
      html += '<div class="les-learn">' + sec.learn + '</div>';

      // Code block — use innerHTML with highlighted HTML
      if (sec.code) {
        html += '<div class="les-code-wrap' + (sec.code.kit ? ' les-code-kit' : '') + '">';
        html += '<button class="les-copy-btn" onclick="window._copyCode(this)" data-sec="' + sec.id + '">Copy</button>';
        if (sec.code.kit) html += '<button class="les-copy-btn les-kit-load" onclick="window._loadKitIntoEditor()">Load into the deliverable editor</button>';
        html += '<pre class="les-code">' + highlightJava(codeSnippet(sec.code)) + '</pre>';
        html += '</div>';
      }

      // Check block
      if (sec.check) {
        var isWritten = sec.check.type === 'written_answer';
        var mcLockLeft = (!isWritten && !isDone) ? Math.max(0, (_mcLockUntil[sec.id] || 0) - Date.now()) : 0;
        html += '<div class="les-check' + (sec.isTheory ? ' les-check-theory' : '') + (mcLockLeft > 0 ? ' les-check-locked' : '') + '" id="les-check-' + sec.id + '">';
        if (isDone && !isWritten) {
          // Already answered MC — show collapsed success
          html += '<div class="les-check-done">&#10003; Correct</div>';
        } else if (isDone && isWritten) {
          // Completed written answer — show read-only textarea + feedback wrap restored from local progress
          html += '<div class="les-check-done" id="les-wdone-badge-' + sec.id + '">&#10003; Submitted</div>';
          html += '<div class="les-written-done-detail" id="les-wdone-' + sec.id + '" style="display:none">';
          html += '<div class="les-check-q" id="les-q-' + sec.id + '">' + esc(sec.check.question) + '</div>';
          html += '<textarea class="les-written-area les-written-locked" id="les-written-' + sec.id + '" aria-labelledby="les-q-' + sec.id + '" placeholder="Type your answer here..." readonly></textarea>';
          html += '<div class="les-written-footer">';
          html += '<span class="les-written-count" id="les-wcount-' + sec.id + '"></span>';
          html += '<button class="les-written-submit les-written-submitted" id="les-wsubmit-' + sec.id + '" style="display:none" onclick="window._submitWrittenAnswer(\'' + sec.id + '\')" disabled>Submit Answer</button>';
          html += '</div>';
          html += '<div class="les-written-attempts" id="les-wattempts-' + sec.id + '" style="display:none"></div>';
          html += '<div class="les-written-error" id="les-werror-' + sec.id + '" style="display:none"></div>';
          html += '<div class="theory-feedback-wrap" id="les-wfeedback-' + sec.id + '"></div>';
          html += '</div>';
        } else if (isWritten) {
          // Written answer check
          html += '<div class="les-check-icon">' + (window.RT_ICONS ? window.RT_ICONS.pencil : '') + '</div>';
          if (sec.check.graded === false) {
            html += '<div class="les-reflection-label">' + (window.rtIcon ? window.rtIcon('pencil') : '') + '<span>Reflection &mdash; share with your mentor. There is no single right answer; your answer is kept in your progress file and is not scored.</span></div>';
          }
          html += '<div class="les-check-q" id="les-q-' + sec.id + '">' + esc(sec.check.question) + '</div>';
          html += '<textarea class="les-written-area" id="les-written-' + sec.id + '" aria-labelledby="les-q-' + sec.id + '" placeholder="Type your answer here..."></textarea>';
          html += '<div class="les-written-footer">';
          html += '<span class="les-written-count" id="les-wcount-' + sec.id + '">0 / ' + minWordsOf(sec.check) + ' words minimum</span>';
          html += '<button class="les-written-submit" id="les-wsubmit-' + sec.id + '" onclick="window._submitWrittenAnswer(\'' + sec.id + '\')" disabled>Submit Answer</button>';
          html += '</div>';
          html += '<div class="les-written-attempts" id="les-wattempts-' + sec.id + '" style="display:none"></div>';
          html += '<div class="les-written-error" id="les-werror-' + sec.id + '" style="display:none"></div>';
          html += '<div class="theory-feedback-wrap" id="les-wfeedback-' + sec.id + '"></div>';
        } else {
          // Multiple choice check
          html += '<div class="les-check-icon">' + (window.RT_ICONS ? window.RT_ICONS.help : '') + '</div>';
          html += '<div class="les-check-q">' + esc(sec.check.question) + '</div>';
          _mcAttempts[sec.id] = Math.max(_mcAttempts[sec.id] || 0, storedMcAttempts(phaseId, sec.id));
          html += '<div class="les-check-opts" id="les-opts-' + sec.id + '">';
          html += mcOptionsHtml(phaseId, sec, _mcAttempts[sec.id]);
          html += '</div>';
          html += '<div class="les-check-explain" id="les-explain-' + sec.id + '" style="display:none"></div>';
          if (mcLockLeft > 0) html += lockNoteHtml(sec.id, mcLockLeft);
        }
        html += '</div>';
      } else {
        // No check — section completes automatically after reading
        if (!isDone) {
          html += '<div class="les-auto-complete">';
          html += '<button class="les-continue-btn" onclick="window._completeSection(\'' + sec.id + '\')">Continue &rarr;</button>';
          html += '</div>';
        }
      }

      // Mentor tip
      if (sec.mentorTip) {
        html += '<div class="les-tip">';
        html += '<div class="les-tip-toggle" onclick="window._toggleTip(this)">';
        html += '<span class="les-tip-icon">' + (window.RT_ICONS ? window.RT_ICONS.bulb : '') + '</span> Mentor Tip <span class="les-tip-arrow">&#9656;</span>';
        html += '</div>';
        html += '<div class="les-tip-body" style="display:none">' + esc(sec.mentorTip) + '</div>';
        html += '</div>';
      }

      html += '</div>'; // les-sec-body
      html += '</div>'; // les-section
    }

    el.innerHTML = html;

    // Attach listeners and restore saved answers for ALL written-answer sections (active AND completed)
    for (var wi = 0; wi < sections.length; wi++) {
      if (sections[wi].check && sections[wi].check.type === 'written_answer') {
        var wiDone = lessonState.completed.indexOf(sections[wi].id) !== -1;
        (function (sid, minLen, sectionDone) {
          var ta = document.getElementById('les-written-' + sid);
          var countEl = document.getElementById('les-wcount-' + sid);
          var submitBtn = document.getElementById('les-wsubmit-' + sid);
          if (!ta) return;

          // Attach input listener for active (non-done) sections
          if (!sectionDone) {
            ta.addEventListener('input', function () {
              var words = wordCount(ta.value);
              if (countEl) countEl.textContent = words + ' / ' + minLen + ' words minimum';
              if (submitBtn) submitBtn.disabled = (words < minLen) || _theoryCoolingLeft(sid) > 0;
            });
          }

          // Restore a previously saved answer from local progress (both done and active)
          var savedPhase = RTStore.get().curriculum.phases[phaseId];
          var saved = savedPhase && savedPhase.theoryAnswers && savedPhase.theoryAnswers[sid];
          if (saved) {
            ta.value = saved.answer || '';
            _theoryAttemptCounts[sid] = saved.attempts || 1;
            var graded = saved.status === 'graded';

            // Show attempt count
            var attemptsEl = document.getElementById('les-wattempts-' + sid);
            if (attemptsEl && saved.attempts) {
              attemptsEl.textContent = 'Submitted ' + saved.attempts + ' time' + (saved.attempts > 1 ? 's' : '');
              attemptsEl.style.display = 'block';
            }

            var fbWrap = document.getElementById('les-wfeedback-' + sid);
            if (!graded) {
              // Saved but not graded (or a mentor-review reflection): stays editable, neutral card, never "passed"
              ta.readOnly = false;
              if (countEl) countEl.textContent = saved.status === 'reflection' ? 'Saved for mentor review' : 'Saved \u2014 not graded';
              if (submitBtn) {
                submitBtn.style.display = '';
                submitBtn.disabled = false;
                submitBtn.textContent = 'Resubmit Answer';
              }
              if (fbWrap) fbWrap.innerHTML = _ungradedTheoryCard(saved.status, saved.feedback);
            } else if (saved.passed) {
              ta.readOnly = true;
              ta.style.borderColor = 'var(--good)';
              ta.style.opacity = '0.85';
              if (countEl) countEl.textContent = _theoryCountLine(phaseId, sid, saved);
              if (submitBtn) {
                submitBtn.style.display = 'none';
                submitBtn.disabled = true;
                submitBtn.classList.add('les-written-submitted');
              }
              if (fbWrap) {
                fbWrap.innerHTML = _restoredTheoryCard(phaseId, sid, saved) +
                  '<div class="les-written-resubmit-link" onclick="window._reviseTheoryAnswer(\'' + sid + '\', true)">Resubmit answer</div>';
              }
            } else {
              ta.readOnly = true;
              ta.style.borderColor = 'var(--warn)';
              ta.style.opacity = '0.85';
              if (countEl) countEl.textContent = _theoryCountLine(phaseId, sid, saved);
              if (submitBtn) submitBtn.style.display = 'none';
              if (fbWrap) {
                fbWrap.innerHTML = _restoredTheoryCard(phaseId, sid, saved) +
                  '<button class="les-written-submit les-written-revise" onclick="window._reviseTheoryAnswer(\'' + sid + '\', false)">Revise &amp; Resubmit</button>';
              }
            }
            // For completed sections, also show the detail panel and hide the simple badge
            if (sectionDone) {
              var doneDetail = document.getElementById('les-wdone-' + sid);
              var doneBadge = document.getElementById('les-wdone-badge-' + sid);
              if (doneDetail) doneDetail.style.display = 'block';
              if (doneBadge) doneBadge.style.display = 'none';
            }
          }
        })(sections[wi].id, minWordsOf(sections[wi].check), wiDone);
      }
    }
  };

  /* ── Section toggling ─────────────────────────────────────────────────── */
  window._toggleSection = function (secId) {
    var sec = document.getElementById('les-sec-' + secId);
    if (!sec) return;
    // Only allow toggling completed sections (re-read) or active
    if (sec.classList.contains('locked')) return;
    var body = document.getElementById('les-body-' + secId);
    if (!body) return;
    var isVisible = body.style.display !== 'none';
    body.style.display = isVisible ? 'none' : 'block';
    // Update arrow
    var arrow = sec.querySelector('.les-sec-expand');
    if (arrow) arrow.innerHTML = isVisible ? '&#9654;' : '&#9660;';
  };

  /* ── Copy code — copies RAW snippet, not highlighted HTML ─────────────── */
  window._copyCode = function (btn) {
    var secId = btn.getAttribute('data-sec');
    // Find the raw snippet from the lesson data
    var phaseId = lessonState.phaseId;
    var sections = window.PHASE_LESSONS[phaseId];
    var rawCode = '';
    if (sections && secId) {
      for (var i = 0; i < sections.length; i++) {
        if (sections[i].id === secId && sections[i].code) {
          rawCode = codeSnippet(sections[i].code);
          break;
        }
      }
    }
    if (!rawCode) {
      // Fallback: get textContent from the pre element
      var pre = btn.parentElement.querySelector('pre');
      if (pre) rawCode = pre.textContent;
    }
    if (!rawCode) return;
    navigator.clipboard.writeText(rawCode).then(function () {
      btn.textContent = 'Copied!';
      setTimeout(function () { btn.textContent = 'Copy'; }, 1500);
    });
  };

  /* ── Phase 5 kit: put the original program into the deliverable editor ── */
  window._loadKitIntoEditor = function () {
    var src = kitSource();
    if (!src) { alert('The Debug Under Pressure program is not loaded.'); return; }
    var ed = document.getElementById('code-editor-phase5');
    if (!ed) { alert('The Phase 5 deliverable editor is not on this page yet \u2014 open the Phase 5 deliverable and try again.'); return; }
    if (ed.value.trim() && ed.value !== src && !confirm('Replace the code in the editor with the original program?')) return;
    ed.value = src;
    try { ed.dispatchEvent(new Event('input', { bubbles: true })); } catch (e) { /* old browsers: value is set anyway */ }
    if (ed.scrollIntoView) ed.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  /* ── Mentor tip toggle ────────────────────────────────────────────────── */
  window._toggleTip = function (header) {
    var body = header.nextElementSibling;
    if (!body) return;
    var isVisible = body.style.display !== 'none';
    body.style.display = isVisible ? 'none' : 'block';
    var arrow = header.querySelector('.les-tip-arrow');
    if (arrow) arrow.innerHTML = isVisible ? '&#9654;' : '&#9660;';
  };

  /* ── Answer a check question ──────────────────────────────────────────── */
  // optIdx is the ORIGINAL option index (options are displayed in mcOrder()).
  var _mcLockUntil = {};
  var _mcLockTimers = {};

  window._answerCheck = function (secId, optIdx) {
    if (lessonState.answeredChecks[secId]) return;
    if ((_mcLockUntil[secId] || 0) > Date.now()) return;   // re-read lock after a wrong answer

    var phaseId = lessonState.phaseId;
    var sec = findLessonSection(phaseId, secId);
    if (!sec || !sec.check || !sec.check.options) return;

    var opt = sec.check.options[optIdx];
    if (!opt) return;
    var optEl = document.getElementById('les-opt-' + secId + '-' + optIdx);
    var explainEl = document.getElementById('les-explain-' + secId);

    // Every click is an observation for mastery tracking (wrong answers included)
    _mcAttempts[secId] = (_mcAttempts[secId] || 0) + 1;
    RTStore.logAttempt({ kind: 'mc', phaseId: phaseId, sectionId: secId, graded: true, correct: !!opt.correct, score: opt.correct ? 100 : 0, attempt: _mcAttempts[secId] });

    if (opt.correct) {
      // Correct answer
      if (optEl) optEl.classList.add('les-correct');
      if (explainEl) {
        explainEl.innerHTML = '<div class="les-explain-icon correct">&#10003;</div> ' + esc(opt.explanation);
        explainEl.className = 'les-check-explain correct';
        explainEl.style.display = 'block';
      }
      lessonState.answeredChecks[secId] = true;

      // Disable all options
      var allOpts = document.querySelectorAll('#les-opts-' + secId + ' .les-opt');
      for (var d = 0; d < allOpts.length; d++) {
        allOpts[d].style.pointerEvents = 'none';
        if (allOpts[d].getAttribute('data-opt') !== String(optIdx)) allOpts[d].style.opacity = '0.4';
      }

      // After a brief delay, complete the section
      setTimeout(function () {
        _doCompleteSection(secId);
      }, 800);
    } else {
      // Wrong answer: show why, then lock the question so the student re-reads the section.
      if (optEl) optEl.classList.add('les-wrong');
      if (explainEl) {
        explainEl.innerHTML = '<div class="les-explain-icon wrong">&#10007;</div> ' + esc(opt.explanation);
        explainEl.className = 'les-check-explain wrong';
        explainEl.style.display = 'block';
      }
      _lockMultipleChoice(secId);
    }
  };

  function _lockMultipleChoice(secId) {
    var ms = lockMs();
    _mcLockUntil[secId] = Date.now() + ms;
    var checkEl = document.getElementById('les-check-' + secId);
    if (checkEl) {
      checkEl.classList.add('les-check-locked');
      var oldNote = document.getElementById('les-locknote-' + secId);
      if (oldNote && oldNote.parentNode) oldNote.parentNode.removeChild(oldNote);
      checkEl.insertAdjacentHTML('beforeend', lockNoteHtml(secId, ms));
    }
    if (_mcLockTimers[secId]) { clearInterval(_mcLockTimers[secId].tick); clearTimeout(_mcLockTimers[secId].done); }
    _mcLockTimers[secId] = {
      tick: setInterval(function () {
        var span = document.getElementById('les-lock-' + secId);
        if (span) span.textContent = String(Math.max(0, Math.ceil(((_mcLockUntil[secId] || 0) - Date.now()) / 1000)));
      }, 1000),
      done: setTimeout(function () { _unlockMultipleChoice(secId); }, ms)
    };
  }

  // Lock expired: clear the note and the explanation, re-render the options in a new order.
  function _unlockMultipleChoice(secId) {
    var t = _mcLockTimers[secId];
    if (t) { clearInterval(t.tick); clearTimeout(t.done); }
    delete _mcLockTimers[secId];
    delete _mcLockUntil[secId];
    var checkEl = document.getElementById('les-check-' + secId);
    if (checkEl) checkEl.classList.remove('les-check-locked');
    var note = document.getElementById('les-locknote-' + secId);
    if (note && note.parentNode) note.parentNode.removeChild(note);
    if (lessonState.answeredChecks[secId]) return;
    var sec = findLessonSection(lessonState.phaseId, secId);
    var optsEl = document.getElementById('les-opts-' + secId);
    if (sec && sec.check && sec.check.options && optsEl) optsEl.innerHTML = mcOptionsHtml(lessonState.phaseId, sec, _mcAttempts[secId] || 0);
    var explainEl = document.getElementById('les-explain-' + secId);
    if (explainEl) {
      explainEl.innerHTML = '';
      explainEl.className = 'les-check-explain';
      explainEl.style.display = 'none';
    }
  }

  /* ── Written answer submission ────────────────────────────────────────── */
  // Cooldown between theory submissions (RT_THEORY_COOLDOWN_MS overrides the 10 s default)
  var _theoryCooldownUntil = {};
  var _theoryCooldownTimers = {};
  // Track attempt counts per section (restored from local progress)
  var _theoryAttemptCounts = {};
  // Multiple-choice click counts per section (for the attempts log)
  var _mcAttempts = {};

  function _theoryCoolingLeft(secId) {
    return Math.max(0, (_theoryCooldownUntil[secId] || 0) - Date.now());
  }

  function _startTheoryCooldown(secId) {
    var ms = theoryCooldownMs();
    if (_theoryCooldownTimers[secId]) clearInterval(_theoryCooldownTimers[secId]);
    delete _theoryCooldownTimers[secId];
    if (ms <= 0) { delete _theoryCooldownUntil[secId]; return; }
    _theoryCooldownUntil[secId] = Date.now() + ms;
    _theoryCooldownTimers[secId] = setInterval(function () {
      _paintTheoryCooldown(secId);
      if (_theoryCoolingLeft(secId) <= 0) {
        clearInterval(_theoryCooldownTimers[secId]);
        delete _theoryCooldownTimers[secId];
        delete _theoryCooldownUntil[secId];
      }
    }, 1000);
  }

  // Show "Wait Ns" on a visible, editable submit button while the cooldown runs.
  function _paintTheoryCooldown(secId) {
    var btn = document.getElementById('les-wsubmit-' + secId);
    var ta = document.getElementById('les-written-' + secId);
    if (!btn || btn.style.display === 'none' || btn.classList.contains('les-written-submitted') || btn.classList.contains('les-written-loading')) return;
    var left = _theoryCoolingLeft(secId);
    if (left > 0) {
      btn.disabled = true;
      btn.textContent = 'Wait ' + Math.ceil(left / 1000) + 's';
    } else if (/^Wait \d+s$/.test(btn.textContent)) {
      var sec = findLessonSection(lessonState.phaseId, secId);
      btn.textContent = 'Resubmit Answer';
      btn.disabled = !ta || ta.readOnly || wordCount(ta.value) < minWordsOf(sec && sec.check);
    }
  }

  var THEORY_FLAG_LABELS = { 'copied': 'Own words needed', 'keyword-dump': 'Full sentences needed', 'too-short': 'Too short', 'copy-note': 'Partly copied' };
  // Flags that stop the key ideas from being counted at all.
  var THEORY_BLOCKING = { 'too-short': true, 'copied': true, 'keyword-dump': true };
  function _theoryFlagLabel(f) {
    return THEORY_FLAG_LABELS[f] || (/^negated:/.test(String(f)) ? 'Says the opposite' : null);
  }
  function _list(a) { return Array.isArray(a) ? a : []; }
  function _theoryIcon(name) { return window.rtIcon ? window.rtIcon(name) : ''; }
  function _theoryRubricOf(phaseId, secId) {
    var sec = findLessonSection(phaseId, secId);
    return (sec && sec.check && sec.check.rubric) || null;
  }
  function _theoryBlocked(check) {
    return _list(check && check.flags).some(function (f) { return THEORY_BLOCKING[f]; });
  }
  function _theoryHitCount(rubric, check) {
    var hits = _list(check && check.hits);
    return ((rubric && rubric.concepts) || []).filter(function (c) { return hits.indexOf(c.id) !== -1; }).length;
  }

  // What is stored for a graded attempt (schema 6 check / bestCheck): never scores or text.
  function _theoryCheckOf(result) {
    var negated = [];
    _list(result.checklist).forEach(function (c) { if (c && c.negated) negated.push(c.id); });
    return {
      v: String(result.graderVersion || ''),
      need: result.need,
      hits: _list(result.hits).slice(),
      missed: _list(result.missed).slice(),
      negated: negated,
      flags: _list(result.flags).slice()
    };
  }

  // A reason line per stored flag, rebuilt by the grader (no measured numbers after a reload).
  function _theoryReasons(flags, ctx) {
    var G = window.RTGrader;
    return _list(flags).map(function (f) { return { flag: f, text: G && G.flagReason ? G.flagReason(f, ctx) : '' }; });
  }

  // The key-idea count, one line per flag, and the checklist (a tick and the title, or a cross,
  // the title and that idea's hint). Shared by the live card and the card restored after a
  // reload. Titles and hints come from the current rubric by concept id (an id it no longer
  // has is skipped); everything that came from stored state is escaped.
  function _theoryChecklistHTML(rubric, check, reasons) {
    var concepts = (rubric && rubric.concepts) || [];
    check = check || {};
    var hits = _list(check.hits), negated = _list(check.negated);
    var blocked = _theoryBlocked(check);
    var total = concepts.length;
    var nHit = _theoryHitCount(rubric, check);
    var need = typeof check.need === 'number' && check.need >= 1 ? Math.min(check.need, total) : total;
    var html = '';
    if (blocked) {
      html += '<div class="theory-count">Key ideas not counted yet</div>';
    } else {
      var opposite = negated.filter(function (id) { return concepts.some(function (c) { return c.id === id; }); }).length;
      html += '<div class="theory-count"><strong>' + nHit + ' of ' + total + ' key ideas</strong>' +
        (nHit < need ? '<span class="theory-need"> \u2014 needs ' + need + ' of ' + total + '</span>'
          : opposite ? '<span class="theory-need"> \u2014 but you wrote the opposite of ' + (opposite === 1 ? 'one' : opposite) + ' idea' + (opposite === 1 ? '' : 's') + '</span>' : '') + '</div>';
    }
    var lines = _list(reasons || _theoryReasons(check.flags, { rubric: rubric }));
    if (lines.length) {
      html += '<ul class="theory-reasons">';
      lines.forEach(function (r) {
        var label = _theoryFlagLabel(r && r.flag);
        if (!label && !(r && r.text)) return;
        html += '<li>' + (label ? '<span class="theory-flag">' + esc(label) + '</span>' : '') +
          (r.text ? '<span class="theory-reason">' + esc(r.text) + '</span>' : '') + '</li>';
      });
      html += '</ul>';
    }
    html += '<ul class="theory-checklist">';
    concepts.forEach(function (c) {
      var title = esc(c.title || c.label || c.id);
      var hint = c.hint ? '<span class="theory-idea-hint">' + esc(c.hint) + '</span>' : '';
      if (blocked) {
        html += '<li class="theory-idea">' + _theoryIcon('circle') + '<span class="theory-idea-text"><span class="theory-sr">To explain: </span>' + title + hint + '</span></li>';
      } else if (hits.indexOf(c.id) !== -1) {
        html += '<li class="theory-idea is-hit">' + _theoryIcon('check') + '<span class="theory-idea-text"><span class="theory-sr">Covered: </span>' + title + '</span></li>';
      } else {
        html += '<li class="theory-idea is-miss">' + _theoryIcon('x') + '<span class="theory-idea-text"><span class="theory-sr">Missing: </span>' + title +
          (negated.indexOf(c.id) !== -1 ? '<span class="theory-idea-note">You wrote the opposite of this.</span>' : '') + hint + '</span></li>';
      }
    });
    html += '</ul>';
    return html;
  }

  // The whole result card: verdict badge, checklist, and any misconception. A failed card says
  // how many ideas are needed; neither ever shows a /100 score.
  function _theoryCardHTML(passed, rubric, check, reasons, misconceptions, extra) {
    var html = '<div class="theory-feedback ' + (passed ? 'passed' : 'failed') + '">';
    html += '<div class="score-badge">' + _theoryIcon(passed ? 'checkCircle' : 'alert') + '<span>' + (passed ? 'Understanding Confirmed' : 'Keep Thinking') + '</span></div>';
    if (check) html += _theoryChecklistHTML(rubric, check, reasons);
    if (!passed && misconceptions && misconceptions.length) {
      html += '<ul class="misconceptions">';
      misconceptions.forEach(function (m) { html += '<li>' + _theoryIcon('alert') + '<span>' + esc(m) + '</span></li>'; });
      html += '</ul>';
    }
    html += extra || '';
    html += '</div>';
    return html;
  }

  // The card for a saved answer after a reload. A passed answer shows the attempt that passed
  // (bestCheck: the stored pass is sticky, so a later failed resubmission never puts a failing
  // checklist under a passed badge); otherwise the latest attempt (check). An answer checked
  // by an earlier rubric keeps its verdict and gets a quiet note; without a stored checklist
  // it shows only the verdict and the saved feedback. Nothing is revoked.
  function _restoredTheoryCard(phaseId, secId, saved) {
    var G = window.RTGrader;
    var current = G && G.VERSION;
    var rubric = _theoryRubricOf(phaseId, secId);
    var sec = findLessonSection(phaseId, secId);
    var passed = !!saved.passed;
    var shown = passed ? saved.bestCheck : saved.check;
    if (shown && typeof shown !== 'object') shown = null;
    var earlier = !shown || shown.v !== current;
    var note = earlier ? '<div class="rubric-version-note">Checked with an earlier rubric. ' + (passed ? 'Your pass stands' : 'Your answer is saved') + '; resubmit to see the key-idea checklist for the current one.</div>' : '';
    if (!shown) {
      var fb = (!passed || !saved.check) && saved.feedback ? '<div class="feedback-text">' + esc(saved.feedback) + '</div>' : '';
      return _theoryCardHTML(passed, rubric, null, null, null, note + fb);
    }
    var reasons = _theoryReasons(shown.flags, {
      rubric: rubric,
      minWords: minWordsOf(sec && sec.check),
      words: G && G.tokens ? G.tokens(saved.answer || '').length : undefined
    });
    // The misconception is not stored; under the same rubric version it is found again exactly.
    var misconceptions = null;
    if (!passed && !earlier && !_theoryBlocked(shown) && typeof window.gradeTheoryAnswer === 'function') {
      var again = window.gradeTheoryAnswer(phaseId, secId, sec && sec.check && sec.check.question, saved.answer || '');
      misconceptions = again && again.misconceptions;
    }
    return _theoryCardHTML(passed, rubric, shown, reasons, misconceptions, note);
  }

  // The status line under a saved answer: key ideas, never a score.
  function _theoryCountLine(phaseId, secId, saved) {
    var shown = saved.passed ? saved.bestCheck : saved.check;
    var rubric = _theoryRubricOf(phaseId, secId);
    var ideas = shown && typeof shown === 'object' && !_theoryBlocked(shown) && rubric
      ? _theoryHitCount(rubric, shown) + ' of ' + rubric.concepts.length + ' key ideas' : '';
    if (saved.passed) return '\u2713 Passed' + (ideas ? ' \u2014 ' + ideas : '');
    return (ideas ? ideas + ' \u2014 ' : '') + 'Revision needed';
  }

  // Neutral card for answers that are saved but not graded (or kept for a mentor)
  function _ungradedTheoryCard(status, feedback) {
    var isReflection = status === 'reflection';
    var html = '<div class="theory-feedback ungraded">';
    html += '<div class="score-badge">' + (window.rtIcon ? window.rtIcon(isReflection ? 'pencil' : 'save') : '') + (isReflection ? 'Saved for mentor review' : 'Saved — not graded') + '</div>';
    html += '<div class="feedback-text">' + esc(feedback || (isReflection
      ? 'This is a reflection question. Your answer is kept in your progress file for your mentor to read.'
      : 'Automatic grading is not available in this version. Your answer is kept in your progress file so a mentor can read it.')) + '</div>';
    html += '</div>';
    return html;
  }

  window._submitWrittenAnswer = function (secId) {
    // Cooldown between submissions (10 s by default)
    if (_theoryCoolingLeft(secId) > 0) { _paintTheoryCooldown(secId); return; }

    var phaseId = lessonState.phaseId;
    var sections = window.PHASE_LESSONS[phaseId];
    if (!sections) return;

    var sec = null;
    for (var si = 0; si < sections.length; si++) {
      if (sections[si].id === secId) { sec = sections[si]; break; }
    }
    if (!sec || !sec.check || sec.check.type !== 'written_answer') return;

    var textarea = document.getElementById('les-written-' + secId);
    var errorEl = document.getElementById('les-werror-' + secId);
    var submitBtn = document.getElementById('les-wsubmit-' + secId);
    if (!textarea) return;

    var answer = textarea.value.trim();
    var minWords = minWordsOf(sec.check);

    if (wordCount(answer) < minWords) {
      if (errorEl) {
        errorEl.textContent = 'Write at least ' + minWords + ' words \u2014 explain it in full sentences.';
        errorEl.style.display = 'block';
      }
      return;
    }

    // Hide error
    if (errorEl) errorEl.style.display = 'none';

    // Disable textarea and button while grading (local, synchronous)
    textarea.readOnly = true;
    textarea.style.opacity = '0.7';
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = 'Saving...';
      submitBtn.classList.add('les-written-loading');
    }

    // Grade locally (js/grader.js). Nothing leaves the browser.
    var result = window.gradeTheoryAnswer(phaseId, secId, sec.check.question, answer);
    if (result && result.error) {
      alert(result.message);
      textarea.readOnly = false;
      textarea.style.opacity = '1';
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Submit Answer';
        submitBtn.classList.remove('les-written-loading');
      }
      return;
    }
    _startTheoryCooldown(secId);
    _renderTheoryFeedback(secId, result, answer, phaseId, textarea, submitBtn);
  };

  function _renderTheoryFeedback(secId, result, answer, phaseId, textarea, submitBtn) {
    var feedbackWrap = document.getElementById('les-wfeedback-' + secId);
    if (!feedbackWrap) return;

    // No result means the grader is unavailable: save as ungraded. Never auto-pass.
    if (!result || !result.status) {
      result = { status: 'ungraded', passed: null, score: null, feedback: '', strengths: [], misconceptions: [], suggestion: '' };
    }

    var attemptNum = (_theoryAttemptCounts[secId] || 0) + 1;
    _theoryAttemptCounts[secId] = attemptNum;

    // Ungraded / reflection: save, show the neutral card, keep the answer editable
    if (result.status !== 'graded') {
      var isReflection = result.status === 'reflection';
      feedbackWrap.innerHTML = _ungradedTheoryCard(result.status, result.feedback);
      var attemptsElU = document.getElementById('les-wattempts-' + secId);
      if (attemptsElU) {
        attemptsElU.textContent = 'Submitted ' + attemptNum + ' time' + (attemptNum > 1 ? 's' : '');
        attemptsElU.style.display = 'block';
      }
      _saveTheoryAnswer(secId, answer, result, false, attemptNum, phaseId);
      RTStore.logAttempt({ kind: 'theory', phaseId: phaseId, sectionId: secId, graded: false, correct: null, score: null, attempt: attemptNum });
      textarea.readOnly = false;
      textarea.style.opacity = '1';
      textarea.style.borderColor = '';
      if (submitBtn) {
        submitBtn.style.display = '';
        submitBtn.disabled = false;
        submitBtn.textContent = 'Resubmit Answer';
        submitBtn.classList.remove('les-written-loading');
      }
      _paintTheoryCooldown(secId);
      // A reflection counts as complete once saved; an ungraded answer does not.
      if (isReflection && lessonState.completed.indexOf(secId) === -1) {
        setTimeout(function () { _doCompleteSection(secId); }, 800);
      }
      return;
    }

    var passed = result.passed === true;   // the rubric grader decides; score is informational

    // A section that was already passed is not new evidence: its resubmissions are logged
    // ungraded so they cannot push mastery (read BEFORE this attempt is saved).
    var phEntry = RTStore.get().curriculum.phases[phaseId];
    var alreadyPassed = !!(phEntry && phEntry.theoryAnswers && phEntry.theoryAnswers[secId] && phEntry.theoryAnswers[secId].passed);

    // Build the feedback card: verdict, key ideas, flag reasons, checklist, misconception
    var html = _theoryCardHTML(passed, _theoryRubricOf(phaseId, secId), _theoryCheckOf(result), result.reasons, result.misconceptions, '');

    // Resubmit controls
    if (!passed) {
      html += '<button class="les-written-submit les-written-revise" onclick="window._reviseTheoryAnswer(\'' + secId + '\', false)">Revise &amp; Resubmit</button>';
    } else {
      html += '<div class="les-written-resubmit-link" onclick="window._reviseTheoryAnswer(\'' + secId + '\', true)">Resubmit answer</div>';
    }

    feedbackWrap.innerHTML = html;

    // Update attempt count display
    var attemptsEl = document.getElementById('les-wattempts-' + secId);
    if (attemptsEl) {
      attemptsEl.textContent = 'Submitted ' + attemptNum + ' time' + (attemptNum > 1 ? 's' : '');
      attemptsEl.style.display = 'block';
    }

    // Save locally with history, and log the graded attempt for mastery tracking
    _saveTheoryAnswer(secId, answer, result, passed, attemptNum, phaseId);
    RTStore.logAttempt({ kind: 'theory', phaseId: phaseId, sectionId: secId, graded: !alreadyPassed, correct: alreadyPassed ? null : passed, score: alreadyPassed ? null : result.score, attempt: attemptNum });

    if (passed) {
      lessonState.answeredChecks[secId] = true;
      textarea.style.borderColor = 'var(--good)';
      textarea.style.opacity = '0.85';
      if (submitBtn) {
        submitBtn.textContent = '\u2713 Passed';
        submitBtn.classList.remove('les-written-loading');
        submitBtn.classList.add('les-written-submitted');
        submitBtn.style.display = 'none';
      }
      // Complete section if not already completed
      if (lessonState.completed.indexOf(secId) === -1) {
        setTimeout(function () { _doCompleteSection(secId); }, 1200);
      }
    } else {
      textarea.readOnly = true;
      textarea.style.borderColor = 'var(--warn)';
      textarea.style.opacity = '0.85';
      if (submitBtn) {
        submitBtn.style.display = 'none';
        submitBtn.classList.remove('les-written-loading');
      }
    }
  }

  // Persist a theory answer (with capped history) into the phase entry in RTStore.
  function _saveTheoryAnswer(secId, answer, result, passed, attemptNum, phaseId) {
    RTStore.update(function (s) {
      var ph = s.curriculum.phases[phaseId];
      if (!ph) {
        ph = RTSchema.createEmptyPhase(phaseId);
        s.curriculum.phases[phaseId] = ph;
      }
      if (!ph.theoryAnswers) ph.theoryAnswers = {};
      var existing = ph.theoryAnswers[secId] || {};
      var graded = result.status === 'graded';
      var now = Date.now();

      var history = (existing.history || []).slice();
      history.push({ ts: now, answer: answer, status: result.status, score: graded ? result.score : null });
      var cap = RTSchema.LIMITS.theoryHistoryPerSection;
      if (history.length > cap) history = history.slice(history.length - cap);

      // Schema 6: the rubric version and key ideas of this attempt (check) and of the attempt
      // that set bestScore (bestCheck). A failed attempt never becomes the bestCheck of an
      // answer that already passed.
      var check = graded ? _theoryCheckOf(result) : null;
      var bestCheck = existing.bestCheck;
      if (check && (result.score > (existing.bestScore || 0) || (!bestCheck && passed))) bestCheck = check;
      var entry = {
        answer: answer,
        status: result.status,
        score: graded ? result.score : null,
        passed: graded ? (passed || existing.passed || false) : (existing.passed || false),
        bestScore: graded ? Math.max(result.score, existing.bestScore || 0) : (existing.bestScore || 0),
        feedback: result.feedback || '',
        attempts: attemptNum,
        lastAttempt: now,
        history: history
      };
      var checkedWith = graded ? result.graderVersion : existing.checkedWith;
      if (checkedWith) entry.checkedWith = checkedWith;
      if (check || existing.check) entry.check = check || existing.check;
      if (bestCheck) entry.bestCheck = bestCheck;
      ph.theoryAnswers[secId] = entry;
    });
  }

  window._reviseTheoryAnswer = function (secId, isPassed) {
    if (isPassed) {
      if (!confirm('You\'ve already passed this section. Resubmitting will update your answer and score. Your completion status won\'t be lost.')) {
        return;
      }
    }
    var textarea = document.getElementById('les-written-' + secId);
    var submitBtn = document.getElementById('les-wsubmit-' + secId);
    var feedbackWrap = document.getElementById('les-wfeedback-' + secId);
    var countEl = document.getElementById('les-wcount-' + secId);

    // Minimum word count for this section
    var revSec = findLessonSection(lessonState.phaseId, secId);
    var minLen = minWordsOf(revSec && revSec.check);

    if (textarea) {
      textarea.readOnly = false;
      textarea.style.borderColor = '';
      textarea.style.opacity = '1';
      textarea.focus();

      // Attach input listener (use a flag to avoid duplicates)
      if (!textarea._hasReviseListener) {
        textarea._hasReviseListener = true;
        textarea.addEventListener('input', function () {
          var words = wordCount(textarea.value);
          if (countEl) countEl.textContent = words + ' / ' + minLen + ' words minimum';
          if (submitBtn) submitBtn.disabled = (words < minLen) || _theoryCoolingLeft(secId) > 0;
        });
      }
    }

    var len = textarea ? wordCount(textarea.value) : 0;
    if (submitBtn) {
      submitBtn.style.display = '';
      submitBtn.disabled = (len < minLen);
      submitBtn.textContent = 'Resubmit Answer';
      submitBtn.classList.remove('les-written-submitted', 'les-written-loading');
      _paintTheoryCooldown(secId);
    }
    if (countEl) {
      countEl.textContent = len + ' / ' + minLen + ' words minimum';
    }
    // Keep feedback visible but dim it
    if (feedbackWrap) {
      var fb = feedbackWrap.querySelector('.theory-feedback');
      if (fb) fb.style.opacity = '0.4';
      var revBtn = feedbackWrap.querySelector('.les-written-revise');
      if (revBtn) revBtn.style.display = 'none';
      var resubLink = feedbackWrap.querySelector('.les-written-resubmit-link');
      if (resubLink) resubLink.style.display = 'none';
    }
  };

  /* ── Complete section (no-check sections) ─────────────────────────────── */
  window._completeSection = function (secId) {
    _doCompleteSection(secId);
  };

  function _doCompleteSection(secId) {
    if (lessonState.completed.indexOf(secId) !== -1) return;
    lessonState.completed.push(secId);

    var phaseId = lessonState.phaseId;
    var sections = window.PHASE_LESSONS[phaseId];
    if (!sections) return;

    var secIdx = -1;
    for (var i = 0; i < sections.length; i++) {
      if (sections[i].id === secId) { secIdx = i; break; }
    }
    if (secIdx === -1) return;

    // Update the completed section's visual state
    var secEl = document.getElementById('les-sec-' + secId);
    if (secEl) {
      secEl.classList.add('done');
      secEl.classList.remove('active');
      // Add checkmark to header
      var numEl = secEl.querySelector('.les-sec-num');
      if (numEl) {
        numEl.className = 'les-sec-check';
        numEl.innerHTML = '&#10003;';
      }
      // Add expand arrow
      var header = secEl.querySelector('.les-sec-header');
      if (header && !header.querySelector('.les-sec-expand')) {
        var arrow = document.createElement('div');
        arrow.className = 'les-sec-expand';
        arrow.innerHTML = '&#9660;';
        header.appendChild(arrow);
      }
      // Collapse the check to a green badge
      var checkEl = document.getElementById('les-check-' + secId);
      if (checkEl) {
        // Determine if this was a written answer section
        var isTheorySec = false;
        for (var si = 0; si < sections.length; si++) {
          if (sections[si].id === secId && sections[si].check && sections[si].check.type === 'written_answer') {
            isTheorySec = true; break;
          }
        }
        checkEl.innerHTML = '<div class="les-check-done">&#10003; ' + (isTheorySec ? 'Submitted' : 'Correct') + '</div>';
      }
    }

    // Collapse current section body after animation
    setTimeout(function () {
      var body = document.getElementById('les-body-' + secId);
      if (body) body.style.display = 'none';
      var arrowEl = secEl ? secEl.querySelector('.les-sec-expand') : null;
      if (arrowEl) arrowEl.innerHTML = '&#9654;';
    }, 400);

    // Unlock and expand next section
    var nextIdx = secIdx + 1;
    if (nextIdx < sections.length) {
      var nextSec = sections[nextIdx];
      var nextEl = document.getElementById('les-sec-' + nextSec.id);
      if (nextEl) {
        nextEl.classList.remove('locked');
        nextEl.classList.add('active');
        // Update the lock icon to a number
        var lockEl = nextEl.querySelector('.les-sec-lock');
        if (lockEl) {
          lockEl.className = 'les-sec-num';
          lockEl.textContent = (nextIdx + 1);
        }
        // Expand body with animation
        var nextBody = document.getElementById('les-body-' + nextSec.id);
        if (nextBody) {
          nextBody.style.display = 'block';
          nextBody.classList.add('les-slide-in');
          setTimeout(function () { nextBody.classList.remove('les-slide-in'); }, 500);
          // Scroll into view
          setTimeout(function () {
            nextEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }, 100);
        }
      }
    }

    // Update progress bar
    var total = sections.length;
    var done = lessonState.completed.length;
    var fillEl = document.getElementById('les-progress-fill');
    if (fillEl) fillEl.style.width = Math.round((done / total) * 100) + '%';
    var labelEl = document.getElementById('les-progress-label');
    if (labelEl) {
      if (done >= total) {
        labelEl.textContent = 'All ' + total + ' sections completed!';
      } else {
        labelEl.textContent = 'Section ' + (done + 1) + ' of ' + total;
      }
    }

    // Save progress locally
    _saveLessonProgress(phaseId, lessonState.completed);
  }

  /* ── Local persistence ────────────────────────────────────────────────── */
  function _saveLessonProgress(phaseId, completedIds) {
    RTStore.update(function (s) {
      var ph = s.curriculum.phases[phaseId];
      if (!ph) {
        ph = RTSchema.createEmptyPhase(phaseId);
        s.curriculum.phases[phaseId] = ph;
      }
      ph.lessonProgress = completedIds.slice();
    });
  }

  /**
   * Load lesson progress from the phase entry in local progress.
   * @param {string} phaseId
   * @param {Object} phaseData - the currData[phaseId] object
   * @returns {Array} completed section IDs
   */
  window.getLessonProgress = function (phaseId, phaseData) {
    if (!phaseData) return [];
    return phaseData.lessonProgress || [];
  };

  /* ══════════════════════════════════════════════════════════════════════════
     ADVANCED / CAPSTONE RENDERER
     ══════════════════════════════════════════════════════════════════════ */

  /**
   * Render advanced module or capstone content as a clean scrollable document.
   * @param {string} phaseId - e.g. 'advanced_command', 'capstone'
   * @param {string} containerId - DOM id to render into
   */
  window.renderAdvancedContent = function (phaseId, containerId) {
    var content = window.ADVANCED_CONTENT[phaseId];
    if (!content) return;

    var el = document.getElementById(containerId);
    if (!el) return;

    var html = '';
    var isCapstone = content.type === 'capstone';

    // Banner
    if (isCapstone) {
      html += '<div class="adv-banner adv-banner-capstone">';
      html += '<span class="adv-banner-icon">\ud83c\udfc6</span> Capstone Project — The final challenge';
      html += '</div>';
    } else {
      html += '<div class="adv-banner adv-banner-advanced">';
      html += '<span class="adv-banner-icon">\ud83c\udf93</span> Advanced Module — Prerequisite: Complete all 5 phases';
      html += '</div>';
    }

    // Estimated time
    html += '<div class="adv-time">Estimated time: ' + esc(content.estimatedTime) + '</div>';

    // Capstone intro + scenario
    if (isCapstone && content.intro) {
      html += '<p class="adv-intro">' + content.intro + '</p>';
    }
    if (isCapstone && content.scenario) {
      html += '<blockquote class="adv-quote">' + content.scenario + '</blockquote>';
    }

    // Sections (advanced modules)
    if (content.sections) {
      for (var i = 0; i < content.sections.length; i++) {
        var sec = content.sections[i];
        html += '<h2 class="adv-h2">' + esc(sec.title) + '</h2>';
        html += '<div class="adv-text">' + sec.content + '</div>';
        if (sec.code) {
          html += '<div class="les-code-wrap">';
          html += '<button class="les-copy-btn" onclick="window._copyAdvCode(this)">Copy</button>';
          html += '<pre class="les-code">' + highlightJava(sec.code) + '</pre>';
          html += '</div>';
        }
      }
    }

    // Capstone requirements (categorized checklists)
    if (isCapstone && content.requirements) {
      html += '<h2 class="adv-h2">Requirements</h2>';
      for (var r = 0; r < content.requirements.length; r++) {
        var req = content.requirements[r];
        html += '<h3 class="adv-h3">' + esc(req.category) + '</h3>';
        html += '<ul class="adv-checklist">';
        for (var ri = 0; ri < req.items.length; ri++) {
          html += '<li class="adv-check-item"><label><input type="checkbox" class="adv-checkbox-input"><span>' + esc(req.items[ri]) + '</span></label></li>';
        }
        html += '</ul>';
      }
    }

    // Capstone deliverables list
    if (isCapstone && content.deliverables) {
      html += '<h2 class="adv-h2">What You\'ll Deliver</h2>';
      html += '<ol class="adv-deliverables">';
      for (var d = 0; d < content.deliverables.length; d++) {
        html += '<li>' + esc(content.deliverables[d]) + '</li>';
      }
      html += '</ol>';
    }

    // Capstone rubric table
    if (isCapstone && content.rubric) {
      html += '<h2 class="adv-h2">Grading Rubric</h2>';
      html += '<table class="adv-table">';
      html += '<thead><tr><th>Category</th><th>Weight</th><th>Description</th></tr></thead>';
      html += '<tbody>';
      for (var t = 0; t < content.rubric.length; t++) {
        var row = content.rubric[t];
        html += '<tr><td><strong>' + esc(row.category) + '</strong></td><td>' + row.weight + '%</td><td>' + esc(row.description) + '</td></tr>';
      }
      html += '</tbody></table>';
    }

    // Advanced module deliverable (not capstone — capstone uses DELIVERABLES in curriculum.html)
    if (!isCapstone && content.deliverable) {
      var del = content.deliverable;
      html += '<div class="adv-deliverable-section">';
      html += '<h2 class="adv-h2">Deliverable: ' + esc(del.title) + '</h2>';
      html += '<p class="adv-text">' + esc(del.description) + '</p>';
      html += '<ul class="adv-checklist">';
      for (var di = 0; di < del.requirements.length; di++) {
        html += '<li class="adv-check-item"><label><input type="checkbox" class="adv-checkbox-input"><span>' + esc(del.requirements[di]) + '</span></label></li>';
      }
      html += '</ul>';
      html += '</div>';
    }

    el.innerHTML = html;
  };

  /* ── Copy code for advanced content (reads from pre textContent) ────── */
  window._copyAdvCode = function (btn) {
    var pre = btn.parentElement.querySelector('pre');
    if (!pre) return;
    navigator.clipboard.writeText(pre.textContent).then(function () {
      btn.textContent = 'Copied!';
      setTimeout(function () { btn.textContent = 'Copy'; }, 1500);
    });
  };

})();
