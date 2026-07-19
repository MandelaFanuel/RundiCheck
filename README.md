# RundiCheck

RundiCheck is a presence management system designed to streamline employee attendance tracking and management. This project utilizes a modern tech stack, including Django with Django REST Framework for the backend, React.js with TypeScript for the frontend, PostgreSQL for the database, and Docker for containerization.

## Table of Contents

- [Features](#features)
- [Technologies](#technologies)
- [Installation](#installation)
- [Usage](#usage)
- [API Documentation](#api-documentation)
- [Contributing](#contributing)
- [License](#license)

## Features

- User authentication and management
- Attendance tracking for employees
- Dashboard for analytics and reports
- Responsive design for mobile and desktop
- RESTful API for seamless integration

## Technologies

- **Backend**: Django, Django REST Framework
- **Frontend**: React.js, TypeScript
- **Database**: PostgreSQL
- **Containerization**: Docker
- **Orchestration**: Docker Compose

## Installation

1. Clone the repository:
   ```
   git clone https://github.com/yourusername/RundiCheck.git
   cd RundiCheck
   ```

2. Set up the environment variables:
   - Copy `.env.example` to `.env` and update the values as needed.

3. Build and run the Docker containers:
   ```
   docker-compose up --build
   ```

4. Access the application:
   - Frontend: [http://localhost:3000](http://localhost:3000)
   - Backend: [http://localhost:8000](http://localhost:8000)

## Usage

- Register a new user or log in with existing credentials.
- Navigate to the dashboard to view attendance reports.
- Manage employee attendance records through the Employees page.

## API Documentation

Refer to the API documentation for detailed information on available endpoints and their usage.

## Contributing

Contributions are welcome! Please open an issue or submit a pull request for any enhancements or bug fixes.

## License

This project is licensed under the MIT License. See the LICENSE file for more details.