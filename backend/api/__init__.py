from fastapi import APIRouter
from api.auth_routes import router as auth_router
from api.vision_routes import router as vision_router
from api.game_routes import router as game_router

api_router = APIRouter()
api_router.include_router(auth_router)
api_router.include_router(vision_router)
api_router.include_router(game_router)
