from dataclasses import dataclass, field
from typing import List, Optional

from app.models.db_models import Part
from app.schemas.api_schemas import GateStatus, OperatingContext


@dataclass
class GateEvaluation:
    gate_status: GateStatus
    hard_block_reason: Optional[str] = None
    missing_fields: List[str] = field(default_factory=list)


def evaluate_candidate(part: Part, context: OperatingContext) -> GateEvaluation:
    """
    Deterministic Compatibility Gate (Hard Constraints + Missing-Data Guardrail).

    Rule 1 (Hard Constraints):
      - voltage_rating == required_voltage
      - torque_rating_nm >= required_torque_nm
      - max_temp_c >= ambient_temp_c

    Rule 2 (Missing Data = Unknown, NOT Compatible):
      - If any mandatory field is None, return ABSTAIN_MISSING_DATA and request engineer review.

    Rule 3 (No Memory Override):
      - HARD_BLOCK can never be overridden by Hindsight experiential memory.
    """
    violations: List[str] = []
    missing_fields: List[str] = []

    # Check voltage constraint
    if part.voltage_rating is None:
        missing_fields.append("part.voltage_rating")
    if context.required_voltage is None:
        missing_fields.append("operating_context.required_voltage")
    if (
        part.voltage_rating is not None
        and context.required_voltage is not None
        and part.voltage_rating != context.required_voltage
    ):
        violations.append(
            f"Voltage mismatch: {part.part_uid} is rated for {part.voltage_rating}V, "
            f"but asset requires {context.required_voltage}V."
        )

    # Check torque constraint
    if part.torque_rating_nm is None:
        missing_fields.append("part.torque_rating_nm")
    if context.required_torque_nm is None:
        missing_fields.append("operating_context.required_torque_nm")
    if (
        part.torque_rating_nm is not None
        and context.required_torque_nm is not None
        and part.torque_rating_nm < context.required_torque_nm
    ):
        violations.append(
            f"Insufficient torque: {part.part_uid} is rated for {part.torque_rating_nm} Nm, "
            f"below asset requirement of {context.required_torque_nm} Nm."
        )

    # Check thermal constraint
    if part.max_temp_c is None:
        missing_fields.append("part.max_temp_c")
    if context.ambient_temp_c is None:
        missing_fields.append("operating_context.ambient_temp_c")
    if (
        part.max_temp_c is not None
        and context.ambient_temp_c is not None
        and part.max_temp_c < context.ambient_temp_c
    ):
        violations.append(
            f"Thermal rating exceeded: {part.part_uid} max rating is {part.max_temp_c}°C, "
            f"below ambient operating temperature of {context.ambient_temp_c}°C."
        )

    # Known hard constraint violations always trigger HARD_BLOCK
    if violations:
        return GateEvaluation(
            gate_status="HARD_BLOCK",
            hard_block_reason=" ".join(violations),
            missing_fields=missing_fields,
        )

    # Missing mandatory fields trigger ABSTAIN_MISSING_DATA (never assumed compatible)
    if missing_fields:
        return GateEvaluation(
            gate_status="ABSTAIN_MISSING_DATA",
            hard_block_reason=(
                f"Missing mandatory specification/context fields ({', '.join(missing_fields)}). "
                "Requires engineer verification."
            ),
            missing_fields=missing_fields,
        )

    return GateEvaluation(gate_status="PASS")

