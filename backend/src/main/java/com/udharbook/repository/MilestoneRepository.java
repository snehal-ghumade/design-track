package com.UdharBook.repository;

import com.UdharBook.model.Milestone;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface MilestoneRepository extends JpaRepository<Milestone, Long> {
    List<Milestone> findByProjectIdOrderBySortOrderAsc(Long projectId);
}
