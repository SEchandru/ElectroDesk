from __future__ import annotations

from datetime import datetime, timezone
from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    JSON,
    String,
    Text,
)
from sqlalchemy.orm import relationship
from .database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String(255), unique=True, index=True, nullable=False)
    full_name = Column(String(255), nullable=False)
    password_hash = Column(String(255), nullable=False)
    role = Column(String(50), default="engineer", nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    settings = relationship("UserSetting", back_populates="user", uselist=False, cascade="all, delete-orphan")
    projects = relationship("Project", back_populates="user", cascade="all, delete-orphan")
    datasheets = relationship("Datasheet", back_populates="user", cascade="all, delete-orphan")
    saved_components = relationship("SavedComponent", back_populates="user", cascade="all, delete-orphan")
    bom_uploads = relationship("BOMUpload", back_populates="user", cascade="all, delete-orphan")


class UserSetting(Base):
    __tablename__ = "user_settings"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False)
    theme = Column(String(20), default="dark", nullable=False)
    unit_system = Column(String(20), default="SI", nullable=False)
    default_currency = Column(String(10), default="INR", nullable=False)
    llm_provider = Column(String(50), default="auto", nullable=False)
    llm_model = Column(String(100), default="", nullable=False)
    llm_api_key_enc = Column(Text, default="", nullable=False)
    mouser_api_key_enc = Column(Text, default="", nullable=False)
    digikey_client_id_enc = Column(Text, default="", nullable=False)
    digikey_client_secret_enc = Column(Text, default="", nullable=False)
    preferred_distributors = Column(JSON, default=lambda: ["Mouser India", "DigiKey India", "element14 India", "RS India", "Robu.in", "ElectronicsComp"])
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    user = relationship("User", back_populates="settings")


class Project(Base):
    __tablename__ = "projects"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    name = Column(String(255), nullable=False)
    description = Column(Text, default="", nullable=False)
    category = Column(String(100), default="Embedded Systems", nullable=False)
    status = Column(String(30), default="active", index=True, nullable=False)  # active | archived
    pcb_notes = Column(Text, default="", nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    user = relationship("User", back_populates="projects")
    components = relationship("ProjectComponent", back_populates="project", cascade="all, delete-orphan")
    datasheets = relationship("Datasheet", back_populates="project")
    saved_calculations = relationship("SavedCalculation", back_populates="project")
    pin_assignments = relationship("PinAssignment", back_populates="project")
    bom_uploads = relationship("BOMUpload", back_populates="project")


class Manufacturer(Base):
    __tablename__ = "manufacturers"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(255), unique=True, index=True, nullable=False)
    website = Column(String(500), default="", nullable=False)
    country = Column(String(100), default="", nullable=False)
    support_url = Column(String(500), default="", nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    components = relationship("Component", back_populates="manufacturer_rel")


class Component(Base):
    __tablename__ = "components"

    id = Column(Integer, primary_key=True, index=True)
    part_number = Column(String(150), unique=True, index=True, nullable=False)
    manufacturer_id = Column(Integer, ForeignKey("manufacturers.id", ondelete="SET NULL"), nullable=True)
    manufacturer_name = Column(String(255), index=True, nullable=False)
    name = Column(String(255), nullable=False)
    category = Column(String(100), index=True, nullable=False)
    package = Column(String(100), default="", nullable=False)
    description = Column(Text, default="", nullable=False)
    datasheet_url = Column(String(500), default="", nullable=False)
    lifecycle_status = Column(String(50), default="Unknown", index=True, nullable=False)
    is_verified_catalog = Column(Boolean, default=True, nullable=False)
    specs = Column(JSON, default=dict, nullable=False)
    pinout = Column(JSON, default=list, nullable=False)
    source_name = Column(String(255), default="Manufacturer Datasheet Reference", nullable=False)
    last_verified_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    manufacturer_rel = relationship("Manufacturer", back_populates="components")
    supplier_listings = relationship("SupplierListing", back_populates="component", cascade="all, delete-orphan")


class ProjectComponent(Base):
    __tablename__ = "project_components"

    id = Column(Integer, primary_key=True, index=True)
    project_id = Column(Integer, ForeignKey("projects.id", ondelete="CASCADE"), index=True, nullable=False)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    component_id = Column(Integer, ForeignKey("components.id", ondelete="SET NULL"), nullable=True)
    part_number = Column(String(150), nullable=False)
    manufacturer = Column(String(255), default="", nullable=False)
    reference_designator = Column(String(100), default="", nullable=False)
    quantity = Column(Integer, default=1, nullable=False)
    package = Column(String(100), default="", nullable=False)
    notes = Column(Text, default="", nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    project = relationship("Project", back_populates="components")


class SavedComponent(Base):
    __tablename__ = "saved_components"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    component_id = Column(Integer, ForeignKey("components.id", ondelete="SET NULL"), nullable=True)
    part_number = Column(String(150), index=True, nullable=False)
    manufacturer = Column(String(255), default="", nullable=False)
    category = Column(String(100), default="", nullable=False)
    package = Column(String(100), default="", nullable=False)
    datasheet_url = Column(String(500), default="", nullable=False)
    specs = Column(JSON, default=dict, nullable=False)
    notes = Column(Text, default="", nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    user = relationship("User", back_populates="saved_components")


class Datasheet(Base):
    __tablename__ = "datasheets"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    project_id = Column(Integer, ForeignKey("projects.id", ondelete="SET NULL"), index=True, nullable=True)
    filename = Column(String(255), nullable=False)
    original_filename = Column(String(255), nullable=False)
    file_path = Column(String(500), nullable=False)
    file_size = Column(Integer, default=0, nullable=False)
    sha256 = Column(String(64), index=True, nullable=False)
    page_count = Column(Integer, default=0, nullable=False)
    extraction_method = Column(String(50), default="pending", nullable=False)  # text | ocr | partial_ocr | scanned_needs_ocr
    ocr_status = Column(String(50), default="pending", nullable=False)
    status = Column(String(30), default="processing", nullable=False)  # processing | ready | error
    error_message = Column(Text, default="", nullable=False)
    component_name = Column(String(255), default="", nullable=False)
    manufacturer = Column(String(255), default="", nullable=False)
    part_number = Column(String(150), default="", nullable=False)
    category = Column(String(100), default="General IC", nullable=False)
    package = Column(String(100), default="", nullable=False)
    summary_json = Column(JSON, default=dict, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    user = relationship("User", back_populates="datasheets")
    project = relationship("Project", back_populates="datasheets")
    extracts = relationship("DatasheetExtract", back_populates="datasheet", cascade="all, delete-orphan")


class DatasheetExtract(Base):
    __tablename__ = "datasheet_extracts"

    id = Column(Integer, primary_key=True, index=True)
    datasheet_id = Column(Integer, ForeignKey("datasheets.id", ondelete="CASCADE"), index=True, nullable=False)
    page_number = Column(Integer, index=True, nullable=False)
    chunk_index = Column(Integer, nullable=False)
    section_title = Column(String(255), default="", nullable=False)
    content = Column(Text, nullable=False)
    tokens_json = Column(JSON, default=dict, nullable=False)
    embedding_json = Column(JSON, nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    datasheet = relationship("Datasheet", back_populates="extracts")


class Calculation(Base):
    __tablename__ = "calculations"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=True)
    calc_type = Column(String(100), index=True, nullable=False)
    category = Column(String(100), index=True, nullable=False)
    title = Column(String(255), nullable=False)
    inputs_json = Column(JSON, default=dict, nullable=False)
    outputs_json = Column(JSON, default=dict, nullable=False)
    formula = Column(Text, default="", nullable=False)
    steps_json = Column(JSON, default=list, nullable=False)
    explanation = Column(Text, default="", nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    saved_entries = relationship("SavedCalculation", back_populates="calculation", cascade="all, delete-orphan")


class SavedCalculation(Base):
    __tablename__ = "saved_calculations"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    project_id = Column(Integer, ForeignKey("projects.id", ondelete="SET NULL"), index=True, nullable=True)
    calculation_id = Column(Integer, ForeignKey("calculations.id", ondelete="CASCADE"), nullable=False)
    label = Column(String(255), default="", nullable=False)
    notes = Column(Text, default="", nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    project = relationship("Project", back_populates="saved_calculations")
    calculation = relationship("Calculation", back_populates="saved_entries")


class MCUModel(Base):
    __tablename__ = "mcu_models"

    id = Column(Integer, primary_key=True, index=True)
    code = Column(String(100), unique=True, index=True, nullable=False)
    name = Column(String(255), nullable=False)
    family = Column(String(100), nullable=False)
    manufacturer = Column(String(150), nullable=False)
    architecture = Column(String(150), nullable=False)
    package = Column(String(100), nullable=False)
    pin_count = Column(Integer, nullable=False)
    flash_kb = Column(Integer, nullable=False)
    sram_kb = Column(Integer, nullable=False)
    core_voltage = Column(String(50), nullable=False)
    io_voltage = Column(String(50), nullable=False)
    reference_manual_url = Column(String(500), default="", nullable=False)
    notes = Column(Text, default="", nullable=False)

    pins = relationship("MCUPin", back_populates="mcu", cascade="all, delete-orphan")
    peripheral_mappings = relationship("PeripheralMapping", back_populates="mcu", cascade="all, delete-orphan")


class MCUPin(Base):
    __tablename__ = "mcu_pins"

    id = Column(Integer, primary_key=True, index=True)
    mcu_id = Column(Integer, ForeignKey("mcu_models.id", ondelete="CASCADE"), index=True, nullable=False)
    pin_number = Column(Integer, nullable=False)
    pin_name = Column(String(100), nullable=False)
    gpio_name = Column(String(100), default="", nullable=False)
    port = Column(String(50), default="", nullable=False)
    default_function = Column(String(150), default="GPIO", nullable=False)
    direction_capabilities = Column(JSON, default=lambda: ["INPUT", "OUTPUT"], nullable=False)
    voltage_tolerance = Column(String(50), default="3.3V", nullable=False)
    max_current_ma = Column(Float, default=20.0, nullable=False)
    is_strapping = Column(Boolean, default=False, nullable=False)
    is_reserved = Column(Boolean, default=False, nullable=False)
    reserved_reason = Column(String(255), default="", nullable=False)
    notes = Column(Text, default="", nullable=False)

    mcu = relationship("MCUModel", back_populates="pins")
    peripherals = relationship("PeripheralMapping", back_populates="pin", cascade="all, delete-orphan")


class PeripheralMapping(Base):
    __tablename__ = "peripheral_mappings"

    id = Column(Integer, primary_key=True, index=True)
    mcu_id = Column(Integer, ForeignKey("mcu_models.id", ondelete="CASCADE"), index=True, nullable=False)
    pin_id = Column(Integer, ForeignKey("mcu_pins.id", ondelete="CASCADE"), index=True, nullable=False)
    peripheral_type = Column(String(50), index=True, nullable=False)
    peripheral_instance = Column(String(50), nullable=False)
    signal_name = Column(String(100), nullable=False)
    alternate_function = Column(String(100), default="", nullable=False)
    restrictions = Column(Text, default="", nullable=False)

    mcu = relationship("MCUModel", back_populates="peripheral_mappings")
    pin = relationship("MCUPin", back_populates="peripherals")


class PinAssignment(Base):
    __tablename__ = "pin_assignments"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    project_id = Column(Integer, ForeignKey("projects.id", ondelete="SET NULL"), index=True, nullable=True)
    mcu_id = Column(Integer, ForeignKey("mcu_models.id", ondelete="CASCADE"), nullable=False)
    name = Column(String(255), nullable=False)
    assignments_json = Column(JSON, default=list, nullable=False)
    conflict_summary_json = Column(JSON, default=dict, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    project = relationship("Project", back_populates="pin_assignments")


class BOMUpload(Base):
    __tablename__ = "bom_uploads"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    project_id = Column(Integer, ForeignKey("projects.id", ondelete="SET NULL"), index=True, nullable=True)
    filename = Column(String(255), nullable=False)
    file_type = Column(String(20), nullable=False)
    status = Column(String(30), default="queued", index=True, nullable=False)  # queued | processing | completed | failed
    progress_pct = Column(Integer, default=0, nullable=False)
    total_items = Column(Integer, default=0, nullable=False)
    green_count = Column(Integer, default=0, nullable=False)
    yellow_count = Column(Integer, default=0, nullable=False)
    orange_count = Column(Integer, default=0, nullable=False)
    red_count = Column(Integer, default=0, nullable=False)
    gray_count = Column(Integer, default=0, nullable=False)
    column_mapping_json = Column(JSON, default=dict, nullable=False)
    error_message = Column(Text, default="", nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    completed_at = Column(DateTime(timezone=True), nullable=True)

    user = relationship("User", back_populates="bom_uploads")
    project = relationship("Project", back_populates="bom_uploads")
    items = relationship("BOMItem", back_populates="bom", cascade="all, delete-orphan")


class BOMItem(Base):
    __tablename__ = "bom_items"

    id = Column(Integer, primary_key=True, index=True)
    bom_id = Column(Integer, ForeignKey("bom_uploads.id", ondelete="CASCADE"), index=True, nullable=False)
    row_number = Column(Integer, nullable=False)
    reference_designator = Column(String(255), default="", nullable=False)
    part_number = Column(String(150), index=True, nullable=False)
    manufacturer = Column(String(255), default="", nullable=False)
    description = Column(Text, default="", nullable=False)
    quantity = Column(Integer, default=1, nullable=False)
    package = Column(String(100), default="", nullable=False)
    supplier = Column(String(150), default="", nullable=False)
    lifecycle_status = Column(String(50), default="Unknown", nullable=False)
    risk_level = Column(String(20), default="GRAY", index=True, nullable=False)  # GREEN | YELLOW | ORANGE | RED | GRAY
    available_suppliers_json = Column(JSON, default=list, nullable=False)
    estimated_lead_time = Column(String(100), default="Unknown", nullable=False)
    single_source_risk = Column(Boolean, default=False, nullable=False)
    alternatives_json = Column(JSON, default=list, nullable=False)
    datasheet_url = Column(String(500), default="", nullable=False)
    source_links_json = Column(JSON, default=list, nullable=False)
    analysis_explanation = Column(Text, default="", nullable=False)
    data_source = Column(String(255), default="Unverified", nullable=False)
    last_checked_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    bom = relationship("BOMUpload", back_populates="items")


class LifecycleRecord(Base):
    __tablename__ = "lifecycle_records"

    id = Column(Integer, primary_key=True, index=True)
    part_number = Column(String(150), index=True, nullable=False)
    manufacturer = Column(String(255), default="", nullable=False)
    lifecycle_status = Column(String(50), nullable=False)  # Active | NRND | Obsolete | EOL | Unknown
    eol_date = Column(String(50), default="", nullable=False)
    last_buy_date = Column(String(50), default="", nullable=False)
    pcn_notice = Column(Text, default="", nullable=False)
    source_name = Column(String(255), nullable=False)
    source_url = Column(String(500), default="", nullable=False)
    verified_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class SupplierListing(Base):
    __tablename__ = "supplier_listings"

    id = Column(Integer, primary_key=True, index=True)
    component_id = Column(Integer, ForeignKey("components.id", ondelete="CASCADE"), nullable=True)
    part_number = Column(String(150), index=True, nullable=False)
    supplier_name = Column(String(150), nullable=False)
    region = Column(String(20), default="IN", nullable=False)
    stock_status = Column(String(50), default="Unknown availability", nullable=False)
    quantity_available = Column(Integer, nullable=True)
    unit_price = Column(Float, nullable=True)
    currency = Column(String(10), default="INR", nullable=False)
    product_url = Column(String(500), default="", nullable=False)
    is_verified_api = Column(Boolean, default=False, nullable=False)
    source_note = Column(String(255), default="", nullable=False)
    last_checked_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    component = relationship("Component", back_populates="supplier_listings")


class ComponentAlternative(Base):
    __tablename__ = "component_alternatives"

    id = Column(Integer, primary_key=True, index=True)
    original_part_number = Column(String(150), index=True, nullable=False)
    alternative_part_number = Column(String(150), index=True, nullable=False)
    alternative_manufacturer = Column(String(255), default="", nullable=False)
    classification = Column(String(100), nullable=False)
    confidence_level = Column(String(30), default="Medium", nullable=False)
    comparison_json = Column(JSON, default=dict, nullable=False)
    pin_mapping_json = Column(JSON, default=list, nullable=False)
    differences_json = Column(JSON, default=list, nullable=False)
    design_considerations = Column(Text, default="", nullable=False)
    source_references_json = Column(JSON, default=list, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class AIConversation(Base):
    __tablename__ = "ai_conversations"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    project_id = Column(Integer, ForeignKey("projects.id", ondelete="SET NULL"), nullable=True)
    datasheet_id = Column(Integer, ForeignKey("datasheets.id", ondelete="SET NULL"), nullable=True)
    title = Column(String(255), default="Engineering Consultation", nullable=False)
    context_module = Column(String(100), default="global", nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    messages = relationship("AIConversationMessage", back_populates="conversation", cascade="all, delete-orphan")


class AIConversationMessage(Base):
    __tablename__ = "ai_conversation_messages"

    id = Column(Integer, primary_key=True, index=True)
    conversation_id = Column(Integer, ForeignKey("ai_conversations.id", ondelete="CASCADE"), index=True, nullable=False)
    role = Column(String(20), nullable=False)  # user | assistant
    content = Column(Text, nullable=False)
    citations_json = Column(JSON, default=list, nullable=False)
    calculations_json = Column(JSON, default=list, nullable=False)
    warnings_json = Column(JSON, default=list, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    conversation = relationship("AIConversation", back_populates="messages")


Index("ix_bom_items_bom_risk", BOMItem.bom_id, BOMItem.risk_level)
Index("ix_datasheet_extracts_ds_page", DatasheetExtract.datasheet_id, DatasheetExtract.page_number)
