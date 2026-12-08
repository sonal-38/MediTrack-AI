"""Protected REST endpoints for authenticated identity and user profiles."""

from flask import Blueprint, g

from app.middleware.auth_middleware import require_auth
from app.schemas.profile_schema import ProfileUpdateSchema
from app.services.profile_service import (
    get_authenticated_identity,
    get_user_profile,
    update_user_profile,
)
from app.utils.responses import JsonResult, ok_response
from app.utils.validators import parse_json_body, validate_schema

profile_bp = Blueprint("profile", __name__, url_prefix="/api/v1")


@profile_bp.get("/auth/me")
@require_auth
def get_auth_me() -> JsonResult:
    """Get authenticated user identity
    ---
    tags:
      - Authentication
    security:
      - BearerAuth: []
    summary: Return the authenticated user's verified Supabase identity
    description: Requires a valid Supabase Bearer JWT. User ID is resolved strictly from verified JWT claims.
    responses:
      200:
        description: Authenticated identity retrieved
        schema:
          allOf:
            - $ref: '#/definitions/SuccessResponse'
            - type: object
              properties:
                data:
                  $ref: '#/definitions/AuthIdentityData'
      401:
        description: Missing, expired, or invalid Bearer token
        schema:
          $ref: '#/definitions/ErrorResponse'
    """
    return ok_response(
        data=get_authenticated_identity(g.current_user),
        message="Authenticated user identity retrieved",
    )


@profile_bp.get("/profile")
@require_auth
def get_profile() -> JsonResult:
    """Get authenticated user profile
    ---
    tags:
      - User Profile
    security:
      - BearerAuth: []
    summary: Return the authenticated user's Supabase profile record
    description: Queries public.profiles using the caller's access token so Row Level Security remains enforced.
    responses:
      200:
        description: User profile retrieved successfully
        schema:
          allOf:
            - $ref: '#/definitions/SuccessResponse'
            - type: object
              properties:
                data:
                  $ref: '#/definitions/ProfileData'
      401:
        description: Missing or invalid authentication token
        schema:
          $ref: '#/definitions/ErrorResponse'
      503:
        description: Supabase service unavailable
        schema:
          $ref: '#/definitions/ErrorResponse'
    """
    profile = get_user_profile(g.access_token, g.current_user)
    return ok_response(
        data=profile,
        message="User profile retrieved successfully",
    )


@profile_bp.patch("/profile")
@require_auth
def patch_profile() -> JsonResult:
    """Update authenticated user profile
    ---
    tags:
      - User Profile
    security:
      - BearerAuth: []
    summary: Update permitted fields of the authenticated user's profile
    description: Validates phone number, date of birth, and IANA timezone. Disallows modifying id, user_id, or role.
    parameters:
      - in: body
        name: body
        required: true
        schema:
          $ref: '#/definitions/ProfileUpdateRequest'
    responses:
      200:
        description: User profile updated successfully
        schema:
          allOf:
            - $ref: '#/definitions/SuccessResponse'
            - type: object
              properties:
                data:
                  $ref: '#/definitions/ProfileData'
      400:
        description: Malformed JSON payload
        schema:
          $ref: '#/definitions/ErrorResponse'
      401:
        description: Missing or invalid authentication token
        schema:
          $ref: '#/definitions/ErrorResponse'
      422:
        description: Validation failed or unauthorized fields supplied
        schema:
          $ref: '#/definitions/ErrorResponse'
      503:
        description: Supabase service unavailable
        schema:
          $ref: '#/definitions/ErrorResponse'
    """
    raw_body = parse_json_body(require_non_empty=True)
    validated = validate_schema(ProfileUpdateSchema, raw_body)
    updated_profile = update_user_profile(g.access_token, g.current_user, validated)
    return ok_response(
        data=updated_profile,
        message="User profile updated successfully",
    )
