"""
Investisseurs suivis par la page Legends, dans l'ordre de la page. `cik` : identifiant, à la SEC, de la société qui
déclare les positions. Bill Ackman : Pershing Square Inc. déclare depuis juin 2026, à la place de Pershing Square
Capital Management (1336528). Mohnish Pabrai déclare par Dalal Street, LLC.
"""

INVESTORS = {
    "buffett": {"name": "Warren Buffett", "firm": "Berkshire Hathaway", "cik": 1067983},
    "hohn": {"name": "Chris Hohn", "firm": "TCI Fund Management", "cik": 1647251},
    "ackman": {"name": "Bill Ackman", "firm": "Pershing Square", "cik": 2026053},
    "smith": {"name": "Terry Smith", "firm": "Fundsmith", "cik": 1569205},
    "tepper": {"name": "David Tepper", "firm": "Appaloosa", "cik": 1656456},
    "klarman": {"name": "Seth Klarman", "firm": "Baupost Group", "cik": 1061768},
    "lilu": {"name": "Li Lu", "firm": "Himalaya Capital", "cik": 1709323},
    "pabrai": {"name": "Mohnish Pabrai", "firm": "Pabrai Investments", "cik": 1549575},
}
