import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import pytest
from app import create_app
from auth import set_password

@pytest.fixture
def app(tmp_path):
    app=create_app({'TESTING':True,'DATA_PATH':str(tmp_path/'data')},start_maintenance=False)
    set_password(app,'test-only-password-123')
    return app

@pytest.fixture
def guest(app):
    return app.test_client()

@pytest.fixture
def client(guest):
    guest.post('/api/login',json={'password':'test-only-password-123'},headers={'X-Request':'GaiaLeaf'})
    guest.environ_base['HTTP_X_REQUEST']='GaiaLeaf'
    return guest
