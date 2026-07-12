from models.database import Base, engine, get_db
from models.user import User
from models.scan_history import ScanHistory

# Initialize tables (In a real app, use Alembic)
Base.metadata.create_all(bind=engine)
