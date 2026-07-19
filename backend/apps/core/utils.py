def generate_unique_id():
    import uuid
    return str(uuid.uuid4())

def format_date(date):
    from datetime import datetime
    return date.strftime("%Y-%m-%d")

def calculate_work_hours(start_time, end_time):
    from datetime import timedelta
    if end_time < start_time:
        raise ValueError("End time must be after start time")
    return (end_time - start_time).total_seconds() / 3600

def is_valid_email(email):
    import re
    email_regex = r'^[a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+\.[a-zA-Z0-9-.]+$'
    return re.match(email_regex, email) is not None