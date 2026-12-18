package com.designtrack.repository;

import com.designtrack.model.GroupExpense;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface GroupExpenseRepository extends JpaRepository<GroupExpense, Long> {
    List<GroupExpense> findByGroupIdOrderByCreatedAtDesc(Long groupId);
}
