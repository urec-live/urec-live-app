import os
import sys
from functools import lru_cache
from pathlib import Path

import pytest

os.environ.setdefault("OPENBLAS_NUM_THREADS", "2")          # several processes run at once, see pytest.ini
HERE = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(HERE))

from demos.clothes import Clothes  # noqa: E402
from demos.rig import Rig  # noqa: E402
from render import Demo  # noqa: E402

EXERCISES = sorted(p.stem for p in (HERE / "definitions").glob("*.json"))


def pytest_collection_modifyitems(items):
    """All tests of an exercise run in the same process, so it's posed only once."""
    for item in items:
        posed = [n for n in ("squat", "calves", "push_up") if n in item.fixturenames]
        key = posed[0] if posed else getattr(item, "callspec", None) and item.callspec.params.get("demo")
        if key:
            item.add_marker(pytest.mark.xdist_group(key))


@lru_cache
def the_rig():
    return Rig()


@lru_cache
def the_clothes():
    return Clothes(the_rig())


@lru_cache(8)
def the_demo(key, count=7):
    return Demo(key, the_rig(), count)


@pytest.fixture
def rig():
    return the_rig()


@pytest.fixture
def clothes():
    return the_clothes()


@pytest.fixture(params=EXERCISES)
def demo(request):
    """Every exercise that has a definition, in 7 poses. Don't change it: it's shared."""
    return the_demo(request.param)


@pytest.fixture
def squat():
    return the_demo("barbell-back-squat")


@pytest.fixture
def calves():
    """On the balls of the feet, on a step, under a machine's pads."""
    return the_demo("seated-calf-raise")


@pytest.fixture
def push_up():
    return the_demo("decline-push-up")
