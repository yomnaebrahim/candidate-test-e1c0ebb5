import datetime


def parse_month(month_str: str) -> datetime.date:
    """Parse "YYYY-MM" into the first day of that month. Raises ValueError on bad input."""
    year, month = month_str.split('-')
    return datetime.date(int(year), int(month), 1)
