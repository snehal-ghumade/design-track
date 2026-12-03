package com.designtrack.repository;

import com.designtrack.model.Project;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface ProjectRepository extends JpaRepository<Project, Long> {
    List<Project> findByDesignerIdOrderByCreatedAtDesc(Long designerId);
    Optional<Project> findByShareToken(String shareToken);
}
