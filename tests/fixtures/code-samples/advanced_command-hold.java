// fixture: advanced_command that uses PedroCommands.hold() as the docs describe — hold(follower, startPose) finishes at once and the follower keeps holding the start pose while the roller loads, then follow() replaces the hold with the first path; explicit static imports (no wildcard); expected: passes, score >= 85, hold() never reported as undeclared or legacy
package org.firstinspires.ftc.teamcode;

import com.qualcomm.robotcore.eventloop.opmode.Autonomous;
import com.qualcomm.robotcore.eventloop.opmode.OpMode;
import com.qualcomm.robotcore.hardware.DcMotor;
import com.qualcomm.robotcore.hardware.HardwareMap;
import com.qualcomm.robotcore.util.ElapsedTime;
import com.pedropathing.api.PoseFactory;
import com.pedropathing.follower.Follower;
import com.pedropathing.ivy.Command;
import com.pedropathing.ivy.Scheduler;
import com.pedropathing.math.Pose;
import com.pedropathing.paths.Path;
import org.firstinspires.ftc.teamcode.pedro.Constants;

import static com.pedropathing.api.Paths.curve;
import static com.pedropathing.api.Paths.line;
import static com.pedropathing.ivy.Scheduler.schedule;
import static com.pedropathing.ivy.groups.Groups.sequential;
import static com.pedropathing.ivy.pedro.PedroCommands.follow;
import static com.pedropathing.ivy.pedro.PedroCommands.hold;

// The roller that pulls game pieces in; its timed command stops it however the command ends
class Roller {
    private final DcMotor motor;
    public Roller(HardwareMap hardwareMap) { motor = hardwareMap.get(DcMotor.class, "roller"); }
    public void spin(double power) { motor.setPower(power); }

    public Command spinFor(double seconds) {
        ElapsedTime clock = new ElapsedTime();
        return Command.build()
            .setStart(() -> { clock.reset(); spin(1.0); })
            .setDone(() -> clock.seconds() >= seconds)
            .setEnd(endCondition -> motor.setPower(0))
            .requiring(this);
    }
}

@Autonomous(name = "HoldThenScore")
public class HoldThenScore extends OpMode {
    private Follower follower;
    private Roller roller;

    private final PoseFactory pf = PoseFactory.degrees();
    private final Pose startPose = pf.of(9, 84, 0);
    private final Pose bend = pf.of(30, 100, 0);
    private final Pose basket = pf.of(20, 124, 135);
    private final Pose parkPose = pf.of(60, 96, 270);

    private Path toBasket() { return curve(startPose, bend, basket).linear(startPose, basket); }
    private Path toPark() { return line(basket, parkPose).linear(basket, parkPose); }

    // hold() hands the follower startPose and is done straight away, so the roller starts loading
    // while the robot stays on its spot; the first follow() then gives the follower a path instead.
    private Command auto() {
        return sequential(
            hold(follower, startPose),
            roller.spinFor(1.0),
            follow(follower, toBasket()),
            roller.spinFor(2.0),
            follow(follower, toPark())
        );
    }

    @Override
    public void init() {
        Scheduler.reset();
        follower = Constants.create(hardwareMap);
        follower.setPose(startPose);
        roller = new Roller(hardwareMap);
    }

    @Override
    public void start() { schedule(auto()); }

    @Override
    public void loop() {
        follower.update();
        Scheduler.execute();
        telemetry.addData("Mode", follower.mode());
        telemetry.addData("Pose", follower.pose());
    }
}

// Comparison: the command version reads top to bottom in the order the robot does things, and it is
// easier to modify — holding the start pose while loading was one more line in sequential(). The state
// machine needed a new enum value and another switch case for the same change.
