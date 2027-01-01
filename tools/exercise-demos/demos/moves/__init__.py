"""Every movement template by the name the definitions use."""
from .bench import DumbbellFly, DumbbellPress, InclineCurl, SkullCrusher
from .hanging import Dip, PullUp
from .hinges import BentRow, Deadlift, ReverseFly
from .loaded import HackSquat, SeatedCalf, StandingCalf
from .lying import BenchPress
from .pulls import LatPulldown, SeatedRow
from .seated import HipAbduction, KneeMachine, LegPress, LeverPress
from .squats import GobletSquat, SplitSquat, Squat
from .supported import HipThrust, OneArmRow, PushUp
from .standing import CableFly, Curl, Extension, FacePull, LateralRaise, OverheadPress, StraightArmPulldown

MOVEMENTS = {
    "squat": Squat,
    "bench press": BenchPress,
    "lat pulldown": LatPulldown,
    "curl": Curl,
    "lateral raise": LateralRaise,
    "elbow extension": Extension,
    "straight-arm pulldown": StraightArmPulldown,
    "face pull": FacePull,
    "cable fly": CableFly,
    "overhead press": OverheadPress,
    "dumbbell press": DumbbellPress,
    "dumbbell fly": DumbbellFly,
    "skull crusher": SkullCrusher,
    "incline curl": InclineCurl,
    "deadlift": Deadlift,
    "bent-over row": BentRow,
    "reverse fly": ReverseFly,
    "one-arm row": OneArmRow,
    "push-up": PushUp,
    "hip thrust": HipThrust,
    "pull-up": PullUp,
    "dip": Dip,
    "goblet squat": GobletSquat,
    "split squat": SplitSquat,
    "lever press": LeverPress,
    "knee machine": KneeMachine,
    "hip abduction": HipAbduction,
    "leg press": LegPress,
    "seated row": SeatedRow,
    "hack squat": HackSquat,
    "standing calf raise": StandingCalf,
    "seated calf raise": SeatedCalf,
}
