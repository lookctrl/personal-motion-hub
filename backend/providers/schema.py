from __future__ import annotations

from typing import Any


CREATIVE_PLAN_SCHEMA: dict[str, Any] = {
    "type": "object",
    "additionalProperties": False,
    "required": [
        "responseType",
        "assistantMessage",
        "readyToPlan",
        "questions",
        "project",
        "script",
        "storyboard",
        "assumptions",
        "warnings",
    ],
    "properties": {
        "responseType": {"const": "creative_plan"},
        "assistantMessage": {"type": "string"},
        "readyToPlan": {"type": "boolean"},
        "questions": {
            "type": "array",
            "maxItems": 6,
            "items": {
                "type": "object",
                "additionalProperties": False,
                "required": ["question", "recommendedAnswer"],
                "properties": {
                    "question": {"type": "string"},
                    "recommendedAnswer": {"type": "string"},
                },
            },
        },
        "project": {
            "type": "object",
            "additionalProperties": False,
            "required": [
                "title",
                "prompt",
                "keyMessage",
                "cta",
                "recipeKey",
                "aspectRatio",
                "width",
                "height",
                "fps",
                "durationSeconds",
                "styleId",
                "fontId",
                "motionIds",
                "referenceMotionIds",
                "soundId",
                "soundEnabled",
                "bgmId",
                "bgmEnabled",
                "bgmVolume",
                "referenceVideoIds",
                "referenceStyleSummary",
            ],
            "properties": {
                "title": {"type": "string"},
                "prompt": {"type": "string"},
                "keyMessage": {"type": "string"},
                "cta": {"type": "string"},
                "recipeKey": {
                    "type": "string",
                    "enum": ["launch", "explainer", "data"],
                },
                "aspectRatio": {
                    "type": "string",
                    "enum": ["16:9", "9:16", "1:1"],
                },
                "width": {"type": "integer", "minimum": 2, "maximum": 4096},
                "height": {"type": "integer", "minimum": 2, "maximum": 4096},
                "fps": {"type": "integer", "enum": [24, 25, 30, 50, 60]},
                "durationSeconds": {
                    "type": "integer",
                    "minimum": 8,
                    "maximum": 300,
                },
                "styleId": {"type": "string"},
                "fontId": {"type": "string"},
                "motionIds": {
                    "type": "array",
                    "maxItems": 8,
                    "items": {"type": "string"},
                },
                "referenceMotionIds": {
                    "type": "array",
                    "maxItems": 8,
                    "items": {"type": "string"},
                },
                "soundId": {"type": "string"},
                "soundEnabled": {"type": "boolean"},
                "bgmId": {"type": "string"},
                "bgmEnabled": {"type": "boolean"},
                "bgmVolume": {
                    "type": "number",
                    "minimum": 0.03,
                    "maximum": 0.6,
                },
                "referenceVideoIds": {
                    "type": "array",
                    "maxItems": 4,
                    "items": {"type": "integer", "minimum": 1},
                },
                "referenceStyleSummary": {"type": "string"},
            },
        },
        "script": {
            "type": "object",
            "additionalProperties": False,
            "required": ["sections"],
            "properties": {
                "sections": {
                    "type": "array",
                    "maxItems": 40,
                    "items": {
                        "type": "object",
                        "additionalProperties": False,
                        "required": ["title", "narration", "onScreenText"],
                        "properties": {
                            "title": {"type": "string"},
                            "narration": {"type": "string"},
                            "onScreenText": {"type": "string"},
                        },
                    },
                },
            },
        },
        "storyboard": {
            "type": "object",
            "additionalProperties": False,
            "required": ["scenes"],
            "properties": {
                "scenes": {
                    "type": "array",
                    "maxItems": 40,
                    "items": {
                        "type": "object",
                        "additionalProperties": False,
                        "required": [
                            "sceneKind",
                            "headline",
                            "body",
                            "durationSeconds",
                            "motionId",
                        ],
                        "properties": {
                            "sceneKind": {
                                "type": "string",
                                "enum": [
                                    "open",
                                    "statement",
                                    "process",
                                    "data",
                                    "feature",
                                    "outro",
                                ],
                            },
                            "headline": {"type": "string"},
                            "body": {"type": "string"},
                            "durationSeconds": {
                                "type": "number",
                                "minimum": 1,
                                "maximum": 30,
                            },
                            "motionId": {"type": "string"},
                        },
                    },
                },
            },
        },
        "assumptions": {
            "type": "array",
            "maxItems": 20,
            "items": {"type": "string"},
        },
        "warnings": {
            "type": "array",
            "maxItems": 20,
            "items": {"type": "string"},
        },
    },
}


TOOL_REQUEST_SCHEMA: dict[str, Any] = {
    "type": "object",
    "additionalProperties": False,
    "required": ["responseType", "assistantMessage", "toolRequests"],
    "properties": {
        "responseType": {"const": "tool_requests"},
        "assistantMessage": {"type": "string"},
        "toolRequests": {
            "type": "array",
            "minItems": 1,
            "maxItems": 4,
            "items": {
                "type": "object",
                "additionalProperties": False,
                "required": ["name", "arguments"],
                "properties": {
                    "name": {
                        "type": "string",
                        "enum": [
                            "search_motions",
                            "get_motion",
                            "search_styles",
                            "search_fonts",
                            "search_sounds",
                            "search_bgm",
                            "search_references",
                            "reference_frames",
                        ],
                    },
                    "arguments": {
                        "type": "object",
                        "additionalProperties": True,
                    },
                },
            },
        },
    },
}


CREATIVE_TURN_SCHEMA: dict[str, Any] = {
    "oneOf": [CREATIVE_PLAN_SCHEMA, TOOL_REQUEST_SCHEMA]
}
